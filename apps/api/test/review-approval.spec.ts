import { createApplicationWithDocs, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

describe('referral-review', () => {
  let ctx: TestCtx;
  let paolo: string;
  let leo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;

  const create = async (applicantId: string, amountPesos: number, tenorMonths: number) =>
    (await createApplicationWithDocs(ctx, paolo, { applicantId, amount: pesos(amountPesos), tenorMonths })).body;
  const recommend = (id: string, body: object, token = paolo) =>
    ctx.http().post(`/applications/${id}/recommendation`).set(auth(token)).send(body);
  const act = (id: string, body: object, token = rina) =>
    ctx.http().post(`/applications/${id}/approval`).set(auth(token)).send(body);
  const view = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const counts = async () => ({
    actions: (await ctx.ds.query('SELECT count(*)::int AS n FROM review_action'))[0].n as number,
    history: (await ctx.ds.query('SELECT count(*)::int AS n FROM activity_history'))[0].n as number,
  });

  const joel = async () => (await create(SEED.applicant.joel, 200_000, 36)).id as string;
  const counterOffer = { action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' };
  /** Joel's case after Paolo's ₱120,000 / 36 counter-offer. */
  const joelPending = async () => {
    const id = await joel();
    await recommend(id, counterOffer).expect(200);
    return id;
  };
  const setBureau = (mode: string) => ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode }).expect(200);

  beforeAll(async () => {
    ctx = await createTestApp();
    leo = await tokenFor(ctx, SEED.staff.leo);
    [paolo, rina, marco, ella] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella].map((id) => tokenFor(ctx, id)),
    );
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await setBureau('NORMAL');
  });
  afterEach(async () => {
    // Authority tests lower Rina's limit or grades; restore the seeded values.
    await ctx.ds.query(
      `UPDATE staff SET approval_limit_centavos = 100000000, allowed_grades = '{A,B,C}' WHERE id = $1`,
      [SEED.staff.rina],
    );
  });
  afterAll(async () => {
    await ctx.app.close();
  });

  describe('Officer recommends on a referred case', () => {
    it('F2 counter-offer', async () => {
      const id = await joel();
      const res = await recommend(id, counterOffer).expect(200);
      expect(res.body.application.status).toBe('PENDING_APPROVAL');
      expect(res.body.recommendation).toMatchObject({
        action: 'COUNTER_OFFER',
        amountCentavos: 12000000,
        tenorMonths: 36,
        reasonCode: 'RR_REDUCED_EXPOSURE',
      });
    });

    it('Reason code required', async () => {
      const id = await joel();
      const res = await recommend(id, { action: 'APPROVE' }).expect(422);
      expect(res.body).toMatchObject({ status: 422 });
      expect((await view(id)).application.status).toBe('REFERRED');
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_MADE_UP' }).expect(422);
    });

    it('Other needs a note', async () => {
      const id = await joel();
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_OTHER' }).expect(422);
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_OTHER', note: 'Known customer' }).expect(200);
    });

    it('Counter-offer outside product limits', async () => {
      const id = await joel();
      const res = await recommend(id, { ...counterOffer, amount: pesos(10_000) }).expect(422);
      expect(res.body.errors.join(' ')).toMatch(/amount must be between/);
    });

    it('Counter-offer above requested amount', async () => {
      const id = await joel();
      await recommend(id, { ...counterOffer, amount: pesos(250_000) }).expect(422);
      expect((await view(id)).application.status).toBe('REFERRED');
    });

    it('Recommendation on wrong status', async () => {
      const approved = await create(SEED.applicant.maria, 150_000, 24);
      expect(approved.status).toBe('APPROVED');
      await recommend(approved.id, counterOffer).expect(409);
      const pending = await joelPending();
      await recommend(pending, counterOffer).expect(409);
    });

    it('Only officers recommend', async () => {
      const id = await joel();
      for (const token of [rina, marco, ella]) {
        const res = await recommend(id, counterOffer, token).expect(403);
        expect(res.body.status).toBe(403);
      }
    });
  });

  describe('Approver acts on a pending case', () => {
    it('F2 approval of the counter-offer', async () => {
      const id = await joelPending();
      const res = await act(id, { action: 'APPROVE' }).expect(200);
      expect(res.body.application.status).toBe('APPROVED');
      expect(res.body.approvedTerms).toMatchObject({ amount: 12000000, tenorMonths: 36, grade: 'C' });
      // Grade C: interest 12000000 x 160bp x 36 = 6912000; floor(18912000 / 36) = 525333 (same value the backoffice previews).
      expect(res.body.approvedTerms.monthlyPaymentCentavos).toBe(525333);
    });

    it('Decline', async () => {
      const id = await joelPending();
      const res = await act(id, { action: 'DECLINE' }).expect(200);
      expect(res.body.application.status).toBe('DECLINED');
      expect(res.body.approvedTerms).toBeNull();
    });

    it('Return to officer', async () => {
      const id = await joelPending();
      const res = await act(id, { action: 'RETURN', note: 'Need payslip' }).expect(200);
      expect(res.body.application.status).toBe('REFERRED');
      await recommend(id, counterOffer).expect(200);
      expect((await view(id)).reviewActions).toHaveLength(3);
    });

    it('Return needs a note', async () => {
      const id = await joelPending();
      await act(id, { action: 'RETURN' }).expect(422);
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
    });

    it('Approve a decline recommendation', async () => {
      const id = await joel();
      await recommend(id, { action: 'DECLINE', reasonCode: 'RR_POLICY_CONCERN' }).expect(200);
      const before = await counts();
      await act(id, { action: 'APPROVE' }).expect(422);
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect(await counts()).toEqual(before);
      await act(id, { action: 'DECLINE' }).expect(200);
    });

    it('Only approvers act', async () => {
      const id = await joelPending();
      for (const token of [paolo, marco, ella]) await act(id, { action: 'APPROVE' }, token).expect(403);
    });

    it('Approval on wrong status', async () => {
      const id = await joel();
      await act(id, { action: 'APPROVE' }).expect(409);
    });

    it('Two approvals at once', async () => {
      const id = await joelPending();
      const results = await Promise.all([act(id, { action: 'APPROVE' }), act(id, { action: 'APPROVE' })]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const [{ n }] = await ctx.ds.query(`SELECT count(*)::int AS n FROM review_action WHERE kind = 'APPROVAL'`);
      expect(n).toBe(1);
    });
  });

  describe('Authority limit enforced in the backend', () => {
    it('Above authority', async () => {
      const id = await joelPending();
      await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = 10000000 WHERE id = $1`, [SEED.staff.rina]);
      const before = await counts();
      const res = await act(id, { action: 'APPROVE' }).expect(403);
      expect(res.body).toMatchObject({
        type: '/problems/authority-breach',
        reason: 'ABOVE_AUTHORITY',
        hint: 'Route to credit committee.',
      });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect(await counts()).toEqual(before);
    });

    it('Grade not allowed', async () => {
      const id = await joelPending();
      await ctx.ds.query(`UPDATE staff SET allowed_grades = '{A,B}' WHERE id = $1`, [SEED.staff.rina]);
      const res = await act(id, { action: 'APPROVE' }).expect(403);
      expect(res.body).toMatchObject({ type: '/problems/authority-breach', reason: 'GRADE_NOT_ALLOWED' });
    });

    it('Approval of an ungraded referral', async () => {
      await setBureau('OUTAGE');
      const id = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      expect((await view(id)).decision.grade).toBeNull();
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      const res = await act(id, { action: 'APPROVE' }).expect(403);
      expect(res.body).toMatchObject({ reason: 'NO_GRADE', hint: 'Route to credit committee.' });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
    });

    it('Ungraded referral can be declined', async () => {
      await setBureau('OUTAGE');
      const id = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      await recommend(id, { action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      const res = await act(id, { action: 'DECLINE' }).expect(200);
      expect(res.body.application.status).toBe('DECLINED');
    });

    it('Within authority', async () => {
      const liza = (await create(SEED.applicant.aboveLimit, 400_000, 36)).id as string;
      await recommend(liza, { action: 'APPROVE', reasonCode: 'RR_GREY_ZONE_ACCEPTABLE' }).expect(200);
      const res = await act(liza, { action: 'APPROVE' }).expect(200);
      expect(res.body.application.status).toBe('APPROVED');
      expect(res.body.approvedTerms).toMatchObject({ amount: 40000000, tenorMonths: 36, grade: 'B' });
    });
  });

  describe('Maker-checker on review', () => {
    it('Recommender cannot approve', async () => {
      const id = await joel();
      // A recommendation made by Rina herself, inserted directly: roles alone would not stop her here.
      await ctx.ds.query(
        `INSERT INTO review_action (application_id, kind, action, actor_id, reason_code, amount_centavos, tenor_months)
         VALUES ($1, 'RECOMMENDATION', 'APPROVE', $2, 'RR_INCOME_VERIFIED', 20000000, 36)`,
        [id, SEED.staff.rina],
      );
      await ctx.ds.query(`UPDATE application SET status = 'PENDING_APPROVAL' WHERE id = $1`, [id]);
      const before = await counts();
      for (const action of ['APPROVE', 'DECLINE']) {
        const res = await act(id, { action }).expect(403);
        expect(res.body.type).toBe('/problems/maker-checker');
      }
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
      expect(await counts()).toEqual(before);
    });
  });

  describe('Approved terms on the case', () => {
    it('Auto-approved F1', async () => {
      const id = (await create(SEED.applicant.maria, 150_000, 24)).id as string;
      expect((await view(id)).approvedTerms).toMatchObject({ amount: 15000000, tenorMonths: 24, grade: 'A' });
    });

    it('Not approved', async () => {
      const id = await joel();
      expect((await view(id)).approvedTerms).toBeNull();
    });
  });

  describe('Review trail is append-only and in history', () => {
    it('F2 history', async () => {
      const id = await joelPending();
      await act(id, { action: 'APPROVE' }).expect(200);
      const body = await view(id);
      const last2 = body.history.slice(-2);
      expect(last2[0]).toMatchObject({
        action: 'Recommended: COUNTER_OFFER',
        actorName: 'Paolo Tan',
        fromStatus: 'REFERRED',
        toStatus: 'PENDING_APPROVAL',
      });
      expect(last2[1]).toMatchObject({
        action: 'Approved',
        actorName: 'Rina Aquino',
        fromStatus: 'PENDING_APPROVAL',
        toStatus: 'APPROVED',
      });
      expect(body.reviewActions.map((a: { kind: string; actorName: string }) => [a.kind, a.actorName])).toEqual([
        ['RECOMMENDATION', 'Paolo Tan'],
        ['APPROVAL', 'Rina Aquino'],
      ]);
    });

    it('Database rejects review edits', async () => {
      await joelPending();
      await expect(ctx.ds.query(`UPDATE review_action SET note = 'x'`)).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query(`DELETE FROM review_action`)).rejects.toThrow(/append-only/);
    });
  });

  describe('Pending approval filter', () => {
    it('lists only PENDING_APPROVAL cases', async () => {
      const pending = await joelPending();
      const ramon = (await create(SEED.applicant.greyZone, 120_000, 24)).id as string;
      expect((await view(ramon)).application.status).toBe('REFERRED');
      const res = await ctx.http().get('/applications?status=PENDING_APPROVAL').set(auth(rina)).expect(200);
      expect(res.body.map((a: { id: string }) => a.id)).toEqual([pending]);
    });
  });

  describe('Committee threshold caps approver authority', () => {
    it('Large limit still blocked', async () => {
      await ctx.ds.query(`UPDATE staff SET approval_limit_centavos = $2 WHERE id = $1`, [SEED.staff.rina, pesos(5_000_000)]);
      const id = (await createApplicationWithDocs(ctx, paolo, {
        applicantId: SEED.applicant.carmen, productId: SEED.product.hl, amount: pesos(4_500_000), tenorMonths: 240,
      })).body.id as string;
      // A decline recommendation is the only normal way an above-threshold case reaches PENDING_APPROVAL; an approve
      // recommendation is then recorded directly, standing in for any other path that could bring one here.
      await recommend(id, { action: 'DECLINE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      await ctx.ds.query(
        `INSERT INTO review_action (application_id, kind, action, actor_id, reason_code, note, amount_centavos, tenor_months)
         VALUES ($1, 'RECOMMENDATION', 'APPROVE', $2, 'RR_INCOME_VERIFIED', null, $3, 240)`,
        [id, SEED.staff.paolo, pesos(4_500_000)],
      );
      const res = await act(id, { action: 'APPROVE' }).expect(403);
      expect(res.body).toMatchObject({ type: '/problems/authority-breach', reason: 'ABOVE_COMMITTEE_THRESHOLD', hint: 'Route to credit committee.' });
      expect((await view(id)).application.status).toBe('PENDING_APPROVAL');
    });
  });
});

