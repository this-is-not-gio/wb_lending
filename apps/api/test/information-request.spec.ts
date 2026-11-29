import { createApplicationWithDocs, createTestApp, resetCases, SEED, TestCtx, tokenFor } from './helpers';

describe('information-request', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let marco: string;
  const OFFICER_TWO = '00000000-0000-4000-8000-0000000000b2';
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;

  /** Joel: referred on a thin file. */
  const referred = async () =>
    (await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })).body.id as string;
  /** Maria: auto-approved, so already past the point where a request or withdrawal is allowed. */
  const approved = async () => (await createApplicationWithDocs(ctx, paolo)).body.id as string;
  const pendingApproval = async () => {
    const id = await referred();
    await ctx
      .http()
      .post(`/applications/${id}/recommendation`)
      .set(auth(paolo))
      .send({ action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' })
      .expect(200);
    return id;
  };

  const sendRequest = (id: string, body: object = { items: [{ label: 'Proof of income' }] }, token = paolo) =>
    ctx.http().post(`/applications/${id}/information-requests`).set(auth(token)).send(body);
  const complete = (id: string, token = paolo) =>
    ctx.http().post(`/applications/${id}/information-requests/current/complete`).set(auth(token)).send({});
  const withdraw = (id: string, body: object = {}, token = paolo) =>
    ctx.http().post(`/applications/${id}/withdraw`).set(auth(token)).send(body);
  const reassign = (id: string, officerId: string, token = paolo) =>
    ctx.http().post(`/applications/${id}/reassign`).set(auth(token)).send({ officerId });
  const view = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const statusOf = async (id: string) => (await view(id)).application.status as string;
  const requestRows = (id: string) =>
    ctx.ds.query('SELECT status, closed_by, closed_at FROM information_request WHERE application_id = $1 ORDER BY requested_at', [id]);
  const historyOf = async (id: string) => (await view(id)).history as { action: string; fromStatus: string | null; toStatus: string; actorName: string }[];

  beforeAll(async () => {
    ctx = await createTestApp();
    [paolo, rina, marco] = await Promise.all([SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco].map((id) => tokenFor(ctx, id)));
    await ctx.ds.query(`INSERT INTO staff (id, name, role, allowed_grades) VALUES ($1, 'Test Officer Two', 'LOAN_OFFICER', '{}')`, [OFFICER_TWO]);
  });
  beforeEach(() => resetCases(ctx.ds));
  afterAll(async () => {
    await resetCases(ctx.ds);
    await ctx.ds.query('DELETE FROM staff WHERE id = $1', [OFFICER_TWO]);
    await ctx.app.close();
  });

  describe('Send an information request', () => {
    it('Request with items and no message', async () => {
      const id = await referred();
      expect(await statusOf(id)).toBe('REFERRED');
      const res = await sendRequest(id).expect(201);
      expect(res.body.application.status).toBe('INFO_REQUESTED');
      expect(res.body.openInformationRequest).toMatchObject({
        items: [{ label: 'Proof of income' }],
        message: null,
        requestedBy: { id: SEED.staff.paolo, name: 'Paolo Tan' },
      });
      expect(res.body.openInformationRequest.requestedAt).toBeTruthy();
      // No item carries a required flag: there is none to set.
      expect(res.body.openInformationRequest.items[0]).toEqual({ label: 'Proof of income' });
    });

    it('Request with a message only', async () => {
      const id = await referred();
      const res = await sendRequest(id, { message: 'Please clarify your employer' }).expect(201);
      expect(res.body.application.status).toBe('INFO_REQUESTED');
      expect(res.body.openInformationRequest).toMatchObject({ items: [], message: 'Please clarify your employer' });
    });

    it.each([
      ['no body fields', {}],
      ['empty items and no message', { items: [] }],
      ['a blank message', { items: [], message: '   ' }],
    ])('Empty request (%s)', async (_label, body) => {
      const id = await referred();
      const res = await sendRequest(id, body).expect(422);
      expect(res.body.errors.join(' ')).toContain('at least one item or a message');
      expect(await statusOf(id)).toBe('REFERRED');
      expect(await requestRows(id)).toHaveLength(0);
    });

    it('A blank item label is refused', async () => {
      const id = await referred();
      await sendRequest(id, { items: [{ label: '  ' }] }).expect(422);
      expect(await statusOf(id)).toBe('REFERRED');
    });

    it('There is no required flag on an item', async () => {
      const id = await referred();
      await sendRequest(id, { items: [{ label: 'Proof of income', required: true }] }).expect(400);
      expect(await statusOf(id)).toBe('REFERRED');
    });

    it('Wrong status', async () => {
      const id = await pendingApproval();
      await sendRequest(id).expect(409);
      expect(await statusOf(id)).toBe('PENDING_APPROVAL');
      expect(await requestRows(id)).toHaveLength(0);
    });

    it.each([['an approver', () => rina], ['loan operations', () => marco]])('Not a loan officer (%s)', async (_who, token) => {
      const id = await referred();
      await sendRequest(id, undefined, token()).expect(403);
      expect(await statusOf(id)).toBe('REFERRED');
    });

    it('Only one open request', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await sendRequest(id, { message: 'again' }).expect(409);
      expect(await requestRows(id)).toHaveLength(1);
    });

    it('The database allows only one OPEN request per application', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await expect(
        ctx.ds.query(`INSERT INTO information_request (application_id, items, status, requested_by) VALUES ($1, '[]', 'OPEN', $2)`, [id, SEED.staff.paolo]),
      ).rejects.toThrow(/information_request_open_uq/);
    });

    it('Unknown case', async () => {
      await sendRequest('99999999-0000-4000-8000-000000000000').expect(404);
    });
  });

  describe('Mark the borrower as complied', () => {
    it('Borrower complied', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      const res = await complete(id).expect(200);
      expect(res.body.application.status).toBe('REFERRED');
      expect(res.body.openInformationRequest).toBeNull();
      // The closed request stays in the view so the Documents card can show its items as received.
      expect(res.body.informationRequests).toHaveLength(1);
      expect(res.body.informationRequests[0]).toMatchObject({ status: 'COMPLIED', items: [{ label: 'Proof of income' }] });
      const [row] = await requestRows(id);
      expect(row.status).toBe('COMPLIED');
      expect(row.closed_by).toBe(SEED.staff.paolo);
      expect(row.closed_at).toBeTruthy();
    });

    it('Nothing outstanding', async () => {
      const id = await referred();
      await complete(id).expect(409);
      expect(await statusOf(id)).toBe('REFERRED');
    });

    it('Not a loan officer', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await complete(id, rina).expect(403);
      expect(await statusOf(id)).toBe('INFO_REQUESTED');
    });

    it('A new request can be sent after the borrower complied', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await complete(id).expect(200);
      await sendRequest(id, { message: 'One more thing' }).expect(201);
      expect(await statusOf(id)).toBe('INFO_REQUESTED');
      expect((await requestRows(id)).map((r: { status: string }) => r.status)).toEqual(['COMPLIED', 'OPEN']);
    });
  });

  describe('Withdraw the application', () => {
    it('Withdraw while waiting on the borrower', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      const res = await withdraw(id).expect(200);
      expect(res.body.application.status).toBe('WITHDRAWN');
      expect(res.body.openInformationRequest).toBeNull();
      const [row] = await requestRows(id);
      expect(row).toMatchObject({ status: 'WITHDRAWN', closed_by: SEED.staff.paolo });
    });

    it('Withdraw a referred case', async () => {
      const id = await referred();
      const res = await withdraw(id).expect(200);
      expect(res.body.application.status).toBe('WITHDRAWN');
    });

    it('The optional note is kept in the activity history', async () => {
      const id = await referred();
      await withdraw(id, { note: 'Borrower chose another lender' }).expect(200);
      const last = (await historyOf(id)).at(-1)!;
      expect(last).toMatchObject({ fromStatus: 'REFERRED', toStatus: 'WITHDRAWN' });
      expect(last.action).toContain('Borrower chose another lender');
    });

    it('Cannot withdraw after approval', async () => {
      const id = await approved();
      await withdraw(id).expect(409);
      expect(await statusOf(id)).toBe('APPROVED');
    });

    it('Cannot withdraw while pending approval', async () => {
      const id = await pendingApproval();
      await withdraw(id).expect(409);
      expect(await statusOf(id)).toBe('PENDING_APPROVAL');
    });

    it('Not a loan officer', async () => {
      const id = await referred();
      await withdraw(id, {}, rina).expect(403);
      expect(await statusOf(id)).toBe('REFERRED');
    });

    it('Withdrawn is final', async () => {
      const id = await referred();
      await withdraw(id).expect(200);
      await sendRequest(id).expect(409);
      await ctx
        .http()
        .post(`/applications/${id}/recommendation`)
        .set(auth(paolo))
        .send({ action: 'DECLINE', reasonCode: 'RR_REDUCED_EXPOSURE' })
        .expect(409);
      await complete(id).expect(409);
      await reassign(id, OFFICER_TWO).expect(409);
      await withdraw(id).expect(409);
      expect(await statusOf(id)).toBe('WITHDRAWN');
    });
  });

  describe('Reassign the case', () => {
    it('Reassign', async () => {
      const id = await referred();
      expect((await view(id)).assignedOfficer).toBeNull();
      const res = await reassign(id, OFFICER_TWO).expect(200);
      expect(res.body.assignedOfficer).toEqual({ id: OFFICER_TWO, name: 'Test Officer Two' });
      expect(res.body.application.status).toBe('REFERRED');
    });

    it('Reassign while waiting on the borrower', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      const res = await reassign(id, OFFICER_TWO).expect(200);
      expect(res.body.assignedOfficer.id).toBe(OFFICER_TWO);
      expect(res.body.application.status).toBe('INFO_REQUESTED');
      expect(res.body.openInformationRequest).not.toBeNull();
    });

    it('Assignment is informational: any loan officer can still act', async () => {
      const id = await referred();
      await reassign(id, OFFICER_TWO).expect(200);
      // Paolo is not the assignee, and can still send a request.
      await sendRequest(id).expect(201);
    });

    it('Invalid target: an approver', async () => {
      const id = await referred();
      const res = await reassign(id, SEED.staff.rina).expect(422);
      expect(res.body.errors.join(' ')).toContain('loan officer');
      expect((await view(id)).assignedOfficer).toBeNull();
    });

    it('Invalid target: an unknown user', async () => {
      const id = await referred();
      await reassign(id, '99999999-0000-4000-8000-000000000000').expect(422);
      expect((await view(id)).assignedOfficer).toBeNull();
    });

    it('Invalid target: the current assignee', async () => {
      const id = await referred();
      await reassign(id, OFFICER_TWO).expect(200);
      await reassign(id, OFFICER_TWO).expect(422);
      expect((await view(id)).assignedOfficer.id).toBe(OFFICER_TWO);
    });

    it('A malformed officer id is a 400', async () => {
      const id = await referred();
      await reassign(id, 'not-a-uuid').expect(400);
    });

    it('Wrong status', async () => {
      const id = await pendingApproval();
      await reassign(id, OFFICER_TWO).expect(409);
      expect((await view(id)).assignedOfficer).toBeNull();
    });

    it('Not a loan officer', async () => {
      const id = await referred();
      await reassign(id, OFFICER_TWO, rina).expect(403);
    });

    it('The officer picker lists loan officers only', async () => {
      const res = await ctx.http().get('/staff?role=LOAN_OFFICER').set(auth(paolo)).expect(200);
      expect(res.body).toEqual([
        { id: SEED.staff.paolo, name: 'Paolo Tan' },
        { id: OFFICER_TWO, name: 'Test Officer Two' },
      ]);
      await ctx.http().get('/staff?role=LOAN_OFFICER').set(auth(rina)).expect(403);
      await ctx.http().get('/staff?role=APPROVER').set(auth(paolo)).expect(400);
      await ctx.http().get('/staff').set(auth(paolo)).expect(400);
    });
  });

  describe('Activity for every change', () => {
    it('History after the loop', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await complete(id).expect(200);
      const rows = (await historyOf(id)).filter((h) => h.fromStatus === 'REFERRED' || h.fromStatus === 'INFO_REQUESTED');
      expect(rows).toEqual([
        expect.objectContaining({ fromStatus: 'REFERRED', toStatus: 'INFO_REQUESTED', actorName: 'Paolo Tan' }),
        expect.objectContaining({ fromStatus: 'INFO_REQUESTED', toStatus: 'REFERRED', actorName: 'Paolo Tan' }),
      ]);
      const full = (await view(id)).history as { createdAt: string }[];
      for (const h of full) expect(new Date(h.createdAt).getTime()).not.toBeNaN();
    });

    it('History after withdraw', async () => {
      const id = await referred();
      await sendRequest(id).expect(201);
      await withdraw(id).expect(200);
      expect((await historyOf(id)).at(-1)).toMatchObject({ fromStatus: 'INFO_REQUESTED', toStatus: 'WITHDRAWN', actorName: 'Paolo Tan' });
    });

    it('History after reassign', async () => {
      const id = await referred();
      await reassign(id, SEED.staff.paolo).expect(200);
      await reassign(id, OFFICER_TWO).expect(200);
      const rows = (await historyOf(id)).filter((h) => h.action.startsWith('Reassigned'));
      expect(rows).toHaveLength(2);
      expect(rows[0].action).toBe('Reassigned from unassigned to Paolo Tan');
      expect(rows[1].action).toBe('Reassigned from Paolo Tan to Test Officer Two');
      for (const r of rows) expect(r).toMatchObject({ fromStatus: 'REFERRED', toStatus: 'REFERRED' });
    });

    it('A refused request writes nothing', async () => {
      const id = await referred();
      const before = (await historyOf(id)).length;
      await sendRequest(id, {}).expect(422);
      await complete(id).expect(409);
      expect((await historyOf(id)).length).toBe(before);
    });
  });
});
