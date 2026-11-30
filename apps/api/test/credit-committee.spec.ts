import { ApplicationService, ReviewService, seedHomeLoanCases } from '@wb-lending/base';
import { createApplicationWithDocs, createTestApp, resetCases, SEED, signOffer, TestCtx, tokenFor } from './helpers';

describe('credit-committee', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  let jose: string;
  let maria: string;
  let leo: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;
  let keySeq = 0;
  const key = () => `cc-key-${++keySeq}`;

  const create = async (applicantId: string, amountPesos: number, tenorMonths: number) =>
    (await createApplicationWithDocs(ctx, paolo, { applicantId, amount: pesos(amountPesos), tenorMonths })).body;
  const recommend = (id: string, body: object, token = paolo) =>
    ctx.http().post(`/applications/${id}/recommendation`).set(auth(token)).send(body);
  const approve = (id: string, token = rina) =>
    ctx.http().post(`/applications/${id}/approval`).set(auth(token)).send({ action: 'APPROVE' });
  const route = (id: string, body: object = { note: 'No bureau score; needs committee' }, token = rina) =>
    ctx.http().post(`/applications/${id}/committee`).set(auth(token)).send(body);
  const vote = (id: string, body: object, token: string) =>
    ctx.http().post(`/applications/${id}/committee/votes`).set(auth(token)).send(body);
  const view = async (id: string, token = paolo) => (await ctx.http().get(`/applications/${id}`).set(auth(token)).expect(200)).body;
  const setBureau = (mode: string) => ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode }).expect(200); // tenant admin only (integrations-console)
  const count = async (table: string, where = 'true') =>
    (await ctx.ds.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`))[0].n as number;

  /** A case referred during a bureau outage (no score, no grade), recommended by Paolo: PENDING_APPROVAL. */
  const outageCase = async () => {
    await setBureau('OUTAGE');
    const id = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
    await setBureau('NORMAL');
    await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
    return id;
  };
  const routedCase = async () => {
    const id = await outageCase();
    await route(id).expect(200);
    return id;
  };
  /** Joel's case after Paolo's PHP 120,000 / 36 counter-offer: grade C, within Rina's authority. */
  const joelPending = async () => {
    const id = (await create(SEED.applicant.joel, 200_000, 36)).id as string;
    await recommend(id, { action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' }).expect(200);
    return id;
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    [paolo, rina, marco, ella, jose, maria] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella, SEED.staff.jose, SEED.staff.maria].map((id) =>
        tokenFor(ctx, id),
      ),
    );
    leo = await tokenFor(ctx, SEED.staff.leo);
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await setBureau('NORMAL');
  });
  afterEach(async () => {
    await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = 100000000, allowed_grades = '{A,B,C}' WHERE id = $1`, [SEED.staff.rina]);
    await ctx.ds.query(`UPDATE staff SET committee_member = true WHERE id = ANY($1)`, [
      [SEED.staff.rina, SEED.staff.jose, SEED.staff.maria],
    ]);
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Route a blocked approval to committee', () => {
    it('Bureau outage case routed', async () => {
      const id = await outageCase();
      expect((await view(id)).decision.grade).toBeNull();
      const res = await route(id, { note: 'No bureau score; needs committee' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_COMMITTEE');
      expect(res.body.committee).toMatchObject({
        routedBy: { id: SEED.staff.rina, name: 'Rina Aquino' },
        reason: 'NO_GRADE',
        note: 'No bureau score; needs committee',
        quorum: 2,
        memberCount: 3,
        approvals: 0,
        resolution: null,
      });
      const last = res.body.history[res.body.history.length - 1];
      expect(last).toMatchObject({
        actorName: 'Rina Aquino',
        fromStatus: 'PENDING_APPROVAL',
        toStatus: 'PENDING_COMMITTEE',
      });
      expect(last.action).toContain('Routed to credit committee');
      expect(last.action).toContain('No bureau score; needs committee');
    });

    it('Within authority is not routed', async () => {
      const id = await joelPending();
      const res = await route(id).expect(422);
      expect(res.body).toMatchObject({ status: 422 });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect(await count('committee_case')).toBe(0);
    });

    it('Above authority routed', async () => {
      const id = await joelPending();
      await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = $1 WHERE id = $2`, [pesos(100_000), SEED.staff.rina]);
      const res = await route(id, { note: 'Above my limit' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_COMMITTEE');
      expect(res.body.committee.reason).toBe('ABOVE_AUTHORITY');
    });

    it('Grade not allowed is routed', async () => {
      const id = await joelPending();
      await ctx.ds.query(`UPDATE staff SET allowed_grades = '{A,B}' WHERE id = $1`, [SEED.staff.rina]);
      const res = await route(id, { note: 'Grade C is outside my authority' }).expect(200);
      expect(res.body.committee.reason).toBe('GRADE_NOT_ALLOWED');
    });

    it('Only approvers route', async () => {
      const id = await outageCase();
      for (const t of [paolo, marco, ella]) {
        const res = await route(id, { note: 'x' }, t).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
    });

    it('Routing needs a note', async () => {
      const id = await outageCase();
      await route(id, {}).expect(422);
      await route(id, { note: '   ' }).expect(422);
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect(await count('committee_case')).toBe(0);
    });

    it('Only pending approval cases are routed', async () => {
      await setBureau('OUTAGE');
      const referred = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      await setBureau('NORMAL');
      await route(referred).expect(409);
      expect((await view(referred)).application.status).toBe('REFERRED');

      const approved = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      expect((await view(approved)).application.status).toBe('APPROVED');
      await route(approved).expect(409);
      expect((await view(approved)).application.status).toBe('APPROVED');
    });

    it('A case the officer recommended declining cannot be routed', async () => {
      await setBureau('OUTAGE');
      const id = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      await recommend(id, { action: 'DECLINE', reasonCode: 'RR_POLICY_CONCERN' }).expect(200);
      await route(id).expect(422);
    });
  });

  describe('Committee voting', () => {
    it('Member votes', async () => {
      const id = await routedCase();
      const res = await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release' }, jose).expect(200);
      expect(res.body.application.status).toBe('PENDING_COMMITTEE');
      expect(res.body.committee.approvals).toBe(1);
      const voted = res.body.committee.members.filter((m: { vote: string | null }) => m.vote);
      expect(voted).toHaveLength(1);
      expect(res.body.committee.members).toHaveLength(3);
      expect(voted[0]).toMatchObject({
        name: 'Jose Santos',
        vote: 'APPROVE_WITH_CONDITIONS',
        conditions: 'Re-pull bureau report before release',
      });
      const last = res.body.history[res.body.history.length - 1];
      expect(last).toMatchObject({ actorName: 'Jose Santos', fromStatus: 'PENDING_COMMITTEE', toStatus: 'PENDING_COMMITTEE' });
      expect(last.action).toBe('Committee vote: approve with conditions');
    });

    it('One vote per member', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'First' }, jose).expect(200);
      await vote(id, { vote: 'DECLINE', note: 'Changed my mind' }, jose).expect(409);
      expect(await count('committee_vote')).toBe(1);
      expect((await view(id)).committee.members[0]).toMatchObject({ vote: 'APPROVE_WITH_CONDITIONS', conditions: 'First' });
    });

    it('Conditions and decline need text', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS' }, jose).expect(422);
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: '  ' }, jose).expect(422);
      await vote(id, { vote: 'DECLINE' }, jose).expect(422);
      expect(await count('committee_vote')).toBe(0);
    });

    it('Non-members cannot vote', async () => {
      const id = await routedCase();
      for (const t of [paolo, marco, ella]) {
        const res = await vote(id, { vote: 'APPROVE' }, t).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
      // An approver who is not on the committee is refused too.
      await ctx.ds.query(`UPDATE staff SET committee_member = false WHERE id = $1`, [SEED.staff.jose]);
      const res = await vote(id, { vote: 'APPROVE' }, jose).expect(403);
      expect(res.body).toMatchObject({ type: '/problems/not-committee-member' });
      expect(await count('committee_vote')).toBe(0);
    });

    it('Recommending officer cannot vote', async () => {
      const id = await routedCase();
      // Jose made the live (latest) recommendation.
      await ctx.ds.query(
        `INSERT INTO review_action (application_id, kind, action, actor_id, reason_code, amount_centavos, tenor_months)
         VALUES ($1, 'RECOMMENDATION', 'APPROVE', $2, 'RR_INCOME_VERIFIED', 15000000, 24)`,
        [id, SEED.staff.jose],
      );
      const res = await vote(id, { vote: 'APPROVE' }, jose).expect(403);
      expect(res.body).toMatchObject({ type: '/problems/maker-checker' });
      expect(await count('committee_vote')).toBe(0);
    });

    it('No vote outside committee', async () => {
      const pending = await outageCase();
      await vote(pending, { vote: 'APPROVE' }, jose).expect(409);
      const approved = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      expect((await view(approved)).application.status).toBe('APPROVED');
      await vote(approved, { vote: 'APPROVE' }, jose).expect(409);
      expect(await count('committee_vote')).toBe(0);
    });

    it('Votes cannot be edited', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'c' }, jose).expect(200);
      await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      await expect(ctx.ds.query(`UPDATE committee_vote SET vote = 'DECLINE' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query(`DELETE FROM committee_vote WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query(`UPDATE committee_resolution SET outcome = 'DECLINED' WHERE application_id = $1`, [id])).rejects.toThrow(
        /append-only/,
      );
      await expect(ctx.ds.query(`DELETE FROM committee_resolution WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      expect(await count('committee_vote')).toBe(2);
      expect(await count('committee_resolution')).toBe(1);
    });
  });

  describe('Quorum resolves the case', () => {
    it('Quorum reached', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release' }, jose).expect(200);
      const res = await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      expect(res.body.application.status).toBe('APPROVED');
      expect(res.body.approvedTerms).toMatchObject({ amount: 15_000_000, tenorMonths: 24, grade: 'E' });
      const resolution = res.body.committee.resolution;
      expect(resolution.outcome).toBe('APPROVED');
      expect(resolution.conditions).toContain('Re-pull bureau report before release');
      expect(resolution.minutes).toContain('Jose Santos: Approve with conditions - Re-pull bureau report before release');
      expect(resolution.minutes).toContain('Maria Villareal: Approve');
      expect(resolution.minutes).toContain('Quorum: 2 approvals of 3 members');
      expect(resolution.minutes).toContain('No bureau score: priced at grade E');

      // The committee outcome is an approval review action by the voter whose vote resolved the case.
      const outcome = res.body.reviewActions[res.body.reviewActions.length - 1];
      expect(outcome).toMatchObject({ kind: 'APPROVAL', action: 'APPROVE', actorName: 'Maria Villareal', amountCentavos: 15_000_000 });
      const last = res.body.history[res.body.history.length - 1];
      expect(last).toMatchObject({
        action: 'Committee approved: quorum 2 reached',
        actorName: 'Maria Villareal',
        fromStatus: 'PENDING_COMMITTEE',
        toStatus: 'APPROVED',
      });
    });

    it('Quorum out of reach', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'DECLINE', note: 'Cannot approve without a score' }, jose).expect(200);
      const res = await vote(id, { vote: 'DECLINE', note: 'Agree with Jose' }, maria).expect(200);
      expect(res.body.application.status).toBe('DECLINED');
      expect(res.body.committee.resolution.outcome).toBe('DECLINED');
      expect(res.body.committee.resolution.minutes).toContain('Jose Santos: Decline - Cannot approve without a score');
      expect(res.body.committee.resolution.minutes).toContain('Maria Villareal: Decline - Agree with Jose');
      const last = res.body.history[res.body.history.length - 1];
      expect(last).toMatchObject({ action: 'Committee declined', toStatus: 'DECLINED' });
      expect(res.body.reviewActions[res.body.reviewActions.length - 1]).toMatchObject({ kind: 'APPROVAL', action: 'DECLINE' });
    });

    it('A case with a grade keeps its grade', async () => {
      const id = await joelPending();
      await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = $1 WHERE id = $2`, [pesos(100_000), SEED.staff.rina]);
      await route(id, { note: 'Above my limit' }).expect(200);
      await vote(id, { vote: 'APPROVE' }, jose).expect(200);
      const res = await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      expect(res.body.approvedTerms).toMatchObject({ amount: pesos(120_000), tenorMonths: 36, grade: 'C' });
      expect(res.body.committee.resolution.minutes).not.toContain('No bureau score');
    });

    it('Approved by committee can be booked', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'Re-pull bureau report before release' }, jose).expect(200);
      await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      await signOffer(ctx, id); // the borrower accepts and signs before booking
      const prepared = await ctx
        .http()
        .post(`/applications/${id}/booking`)
        .set(auth(marco))
        .set('Idempotency-Key', key())
        .expect(200);
      expect(prepared.body.bookingRequest).toMatchObject({ amount: 15_000_000, tenorMonths: 24, grade: 'E', monthlyRateBps: 200 });
      const done = await ctx
        .http()
        .post(`/applications/${id}/booking/check`)
        .set(auth(ella))
        .set('Idempotency-Key', key())
        .send({ action: 'CONFIRM' })
        .expect(200);
      expect(done.body.application.status).toBe('DISBURSED');
      expect(done.body.loanAccount).toMatchObject({ grade: 'E', monthlyRateBps: 200, principalCentavos: 15_000_000 });
    });

    it('Every committee step is in the activity history', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE' }, jose).expect(200);
      await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      const history = (await view(id)).history.map((h: { action: string }) => h.action);
      expect(history).toEqual([
        'Application submitted',
        expect.stringMatching(/^Referred|^Automated/),
        'Recommended: APPROVE',
        expect.stringContaining('Routed to credit committee'),
        'Committee vote: approve',
        'Committee vote: approve',
        'Committee approved: quorum 2 reached',
      ]);
    });

    it('Status filter accepts PENDING_COMMITTEE', async () => {
      const id = await routedCase();
      const other = await joelPending();
      const res = await ctx.http().get('/applications?status=PENDING_COMMITTEE').set(auth(rina)).expect(200);
      const ids = res.body.map((r: { id: string }) => r.id);
      expect(ids).toContain(id);
      expect(ids).not.toContain(other);
      expect(res.body[0]).toMatchObject({ owner: 'Credit committee', slaState: 'ON_TRACK' });
    });
  });

  describe('Committee on the case and agenda', () => {
    it('Agenda for approvers', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE_WITH_CONDITIONS', conditions: 'c' }, jose).expect(200);
      const res = await ctx.http().get('/committee').set(auth(maria)).expect(200);
      expect(res.body.resolved).toEqual([]);
      expect(res.body.waiting).toHaveLength(1);
      expect(res.body.waiting[0]).toMatchObject({
        applicationId: id,
        applicantName: 'Maria Santos',
        amount: 15_000_000,
        approvals: 1,
        voted: 1,
        quorum: 2,
        memberCount: 3,
        status: 'PENDING_COMMITTEE',
        grade: null,
        score: null,
        myVote: null,
      });
      const mine = await ctx.http().get('/committee').set(auth(jose)).expect(200);
      expect(mine.body.waiting[0].myVote).toBe('APPROVE_WITH_CONDITIONS');
    });

    it('Resolved cases move to the resolved list', async () => {
      const id = await routedCase();
      await vote(id, { vote: 'APPROVE' }, jose).expect(200);
      await vote(id, { vote: 'APPROVE' }, maria).expect(200);
      const res = await ctx.http().get('/committee').set(auth(rina)).expect(200);
      expect(res.body.waiting).toEqual([]);
      expect(res.body.resolved[0]).toMatchObject({ applicationId: id, status: 'APPROVED', approvals: 2 });
    });

    it('Agenda refused to other roles', async () => {
      for (const t of [paolo, marco, ella]) {
        const res = await ctx.http().get('/committee').set(auth(t)).expect(403);
        expect(res.body).toMatchObject({ status: 403 });
      }
      await ctx.http().get('/committee').expect(401);
    });

    it('A case never routed has no committee details', async () => {
      const id = await outageCase();
      expect((await view(id)).committee).toBeNull();
    });
  });

  describe('Automatic routing above the committee threshold', () => {
    /** Carmen Lagman's Home loan case, REFERRED (auto-approve limit 0). */
    const homeLoan = async (amountPesos: number, tenorMonths = 240) => {
      const body = (await createApplicationWithDocs(ctx, paolo, {
        applicantId: SEED.applicant.carmen, productId: SEED.product.hl, amount: pesos(amountPesos), tenorMonths,
      })).body;
      expect(body.status).toBe('REFERRED');
      return body.id as string;
    };

    it('Home loan goes to committee', async () => {
      const id = await homeLoan(4_500_000);
      const res = await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_COMMITTEE');
      expect(res.body.committee).toMatchObject({
        routedBy: { id: SEED.staff.paolo, name: 'Paolo Tan' },
        reason: 'ABOVE_COMMITTEE_THRESHOLD',
        note: 'Automatic: amount above ₱1,000,000 committee threshold',
        quorum: 2,
        memberCount: 3,
      });
      const moves = res.body.history.filter((h: { fromStatus: string; toStatus: string }) => h.fromStatus === 'REFERRED');
      expect(moves).toHaveLength(1);
      expect(moves[0]).toMatchObject({ actorName: 'Paolo Tan', fromStatus: 'REFERRED', toStatus: 'PENDING_COMMITTEE' });
      expect(await count('activity_history', `application_id = '${id}' AND to_status = 'PENDING_APPROVAL'`)).toBe(0);
      const agenda = (await ctx.http().get('/committee').set(auth(rina)).expect(200)).body;
      expect(agenda.waiting).toEqual(
        expect.arrayContaining([expect.objectContaining({ applicationId: id, reason: 'ABOVE_COMMITTEE_THRESHOLD', reasonText: 'above committee threshold' })]),
      );
    });

    it('Counter-offer below the threshold goes to an approver', async () => {
      const id = await homeLoan(1_200_000);
      const res = await recommend(id, { action: 'COUNTER_OFFER', amount: pesos(900_000), tenorMonths: 240, reasonCode: 'RR_REDUCED_EXPOSURE' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_APPROVAL');
      expect(await count('committee_case')).toBe(0);
    });

    it('Counter-offer still above the threshold goes to committee', async () => {
      const id = await homeLoan(4_500_000);
      const res = await recommend(id, { action: 'COUNTER_OFFER', amount: pesos(1_000_000) + 1, tenorMonths: 240, reasonCode: 'RR_REDUCED_EXPOSURE' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_COMMITTEE');
    });

    it('Exactly the threshold goes to an approver', async () => {
      const id = await homeLoan(1_000_000);
      const res = await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_APPROVAL');
      expect(await count('committee_case')).toBe(0);
    });

    it('Decline above the threshold goes to an approver', async () => {
      const id = await homeLoan(4_500_000);
      const res = await recommend(id, { action: 'DECLINE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      expect(res.body.application.status).toBe('PENDING_APPROVAL');
      expect(await count('committee_case')).toBe(0);
    });

    it('An approver cannot route an above-threshold case before the officer recommends', async () => {
      const id = await homeLoan(4_500_000);
      await route(id, { note: 'Large home loan' }).expect(409);
      expect((await view(id)).application.status).toBe('REFERRED');
      expect(await count('committee_case')).toBe(0);
    });

    it('The officer cannot vote', async () => {
      const id = await homeLoan(4_500_000);
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      await vote(id, { vote: 'APPROVE' }, paolo).expect(403);
      expect(await count('committee_vote')).toBe(0);
    });

    it('Without a quorum of eligible members the recommendation fails with 409 and nothing is saved', async () => {
      const id = await homeLoan(4_500_000);
      await ctx.ds.query(`UPDATE staff SET committee_member = false WHERE id = ANY($1)`, [[SEED.staff.jose, SEED.staff.maria]]);
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(409);
      expect((await view(id)).application.status).toBe('REFERRED');
      expect(await count('review_action', `application_id = '${id}'`)).toBe(0);
      expect(await count('committee_case')).toBe(0);
    });

    it('Seed: Carmen is REFERRED, the four recommendations above ₱1M are routed to committee and Victor (₱900k counter) stays with an approver, and a second run changes nothing', async () => {
      const applications = ctx.app.get(ApplicationService);
      const review = ctx.app.get(ReviewService);
      await seedHomeLoanCases(ctx.ds, applications, review);
      await seedHomeLoanCases(ctx.ds, applications, review);
      const rows: Array<{ applicant_id: string; status: string; reason: string | null; routed_by: string | null }> = await ctx.ds.query(
        `SELECT a.applicant_id, a.status, cc.reason, cc.routed_by FROM application a
           LEFT JOIN committee_case cc ON cc.application_id = a.id ORDER BY a.applicant_id`,
      );
      expect(rows).toEqual([
        { applicant_id: SEED.applicant.carmen, status: 'REFERRED', reason: null, routed_by: null },
        { applicant_id: SEED.applicant.eduardo, status: 'PENDING_COMMITTEE', reason: 'ABOVE_COMMITTEE_THRESHOLD', routed_by: SEED.staff.paolo },
        { applicant_id: SEED.applicant.lourdes, status: 'PENDING_COMMITTEE', reason: 'ABOVE_COMMITTEE_THRESHOLD', routed_by: SEED.staff.paolo },
        { applicant_id: SEED.applicant.antonio, status: 'PENDING_COMMITTEE', reason: 'ABOVE_COMMITTEE_THRESHOLD', routed_by: SEED.staff.paolo },
        { applicant_id: SEED.applicant.gloria, status: 'PENDING_COMMITTEE', reason: 'ABOVE_COMMITTEE_THRESHOLD', routed_by: SEED.staff.paolo },
        { applicant_id: SEED.applicant.victor, status: 'PENDING_APPROVAL', reason: null, routed_by: null },
      ]);
      const eduardo = await ctx.ds.query(
        `SELECT h.from_status, h.to_status, h.actor_id FROM activity_history h JOIN application a ON a.id = h.application_id
          WHERE a.applicant_id = $1 AND h.from_status = 'REFERRED'`,
        [SEED.applicant.eduardo],
      );
      expect(eduardo).toEqual([{ from_status: 'REFERRED', to_status: 'PENDING_COMMITTEE', actor_id: SEED.staff.paolo }]);
      // Members see Paolo's recommendation before voting.
      const [rec] = await ctx.ds.query(
        `SELECT r.action, r.actor_id, r.amount_centavos::bigint AS amount, r.reason_code FROM review_action r
           JOIN application a ON a.id = r.application_id WHERE a.applicant_id = $1 AND r.kind = 'RECOMMENDATION'`,
        [SEED.applicant.eduardo],
      );
      expect(rec).toMatchObject({ action: 'APPROVE', actor_id: SEED.staff.paolo, amount: String(pesos(3_200_000)), reason_code: 'RR_INCOME_VERIFIED' });
    });
  });
});
