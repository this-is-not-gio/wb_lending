import { ESignSimulator } from '@wb-lending/base';
import { borrowerToken, createApplicationWithDocs, createTestApp, resetCases, SEED, signOffer, TestCtx, tokenFor, uploadPortalDocument } from './helpers';

describe('loan-offer', () => {
  let ctx: TestCtx;
  let paolo: string;
  let rina: string;
  let marco: string;
  let ella: string;
  let leo: string;
  let jose: string;
  let mariaStaff: string;
  let maria: string;
  let joel: string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pesos = (n: number) => n * 100;
  let keySeq = 0;
  const key = () => `offer-key-${Date.now()}-${++keySeq}`;

  const esignMode = (mode: string) => ctx.http().put('/simulators/e-sign').set(auth(leo)).send({ mode }).expect(200);
  const sim = () => ctx.app.get(ESignSimulator);

  /** Maria applies through the portal: auto-approved, offer open. */
  const mariaApproved = async (): Promise<string> => {
    const docs = [(await uploadPortalDocument(ctx, maria, 'GOVERNMENT_ID')).id, (await uploadPortalDocument(ctx, maria, 'PAYSLIP')).id];
    const res = await ctx
      .http()
      .post('/portal/applications')
      .set(auth(maria))
      .send({
        productId: SEED.product.pl, amount: 15000000, tenorMonths: 24, purpose: 'Home renovation', documentIds: docs,
        consents: { creditCheck: true, dataProcessing: true, terms: true },
      })
      .expect(201);
    return res.body.id;
  };
  /** Joel: referred, Paolo counter-offers 120,000 / 36, Rina approves: grade C. */
  const joelApproved = async (): Promise<string> => {
    const id = (await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })).body.id as string;
    await ctx.http().post(`/applications/${id}/recommendation`).set(auth(paolo)).send({ action: 'COUNTER_OFFER', amount: pesos(120_000), tenorMonths: 36, reasonCode: 'RR_REDUCED_EXPOSURE' }).expect(200);
    await ctx.http().post(`/applications/${id}/approval`).set(auth(rina)).send({ action: 'APPROVE' }).expect(200);
    return id;
  };

  /** An approver sends the offer (send-offer): the case is held at OFFER_SENT until the borrower acts. */
  const send = (id: string, token = rina) => ctx.http().post(`/applications/${id}/offer/send`).set(auth(token)).send({});
  const mariaOffer = async (): Promise<string> => {
    const id = await mariaApproved();
    await send(id).expect(200);
    return id;
  };
  const joelOffer = async (): Promise<string> => {
    const id = await joelApproved();
    await send(id).expect(200);
    return id;
  };
  const accept = (id: string, token = maria) => ctx.http().post(`/portal/applications/${id}/offer/accept`).set(auth(token)).send({});
  const decline = (id: string, body: object, token = maria) => ctx.http().post(`/portal/applications/${id}/offer/decline`).set(auth(token)).send(body);
  const agreement = (id: string, token = maria) => ctx.http().get(`/portal/applications/${id}/agreement`).set(auth(token));
  const sign = (id: string, body: object = { acknowledgeDisclosure: true }, k: string | null = key(), token = maria) => {
    const r = ctx.http().post(`/portal/applications/${id}/sign`).set(auth(token));
    if (k) r.set('Idempotency-Key', k);
    return r.send(body);
  };
  const staffView = async (id: string) => (await ctx.http().get(`/applications/${id}`).set(auth(paolo)).expect(200)).body;
  const statusOf = async (id: string) => (await staffView(id)).application.status as string;
  const prepare = (id: string, token = marco) => ctx.http().post(`/applications/${id}/booking`).set(auth(token)).set('Idempotency-Key', key()).send();
  const check = (id: string, body: object, token = ella) => ctx.http().post(`/applications/${id}/booking/check`).set(auth(token)).set('Idempotency-Key', key()).send(body);
  const certRows = async (id: string) => ctx.ds.query('SELECT * FROM signature_certificate WHERE application_id = $1', [id]);
  const callRows = (outcome?: string) =>
    ctx.ds.query(`SELECT outcome FROM integration_call WHERE service = 'e-sign' ${outcome ? `AND outcome = '${outcome}'` : ''}`);

  beforeAll(async () => {
    ctx = await createTestApp();
    [paolo, rina, marco, ella, leo, jose, mariaStaff] = await Promise.all(
      [SEED.staff.paolo, SEED.staff.rina, SEED.staff.marco, SEED.staff.ella, SEED.staff.leo, SEED.staff.jose, SEED.staff.maria].map((id) => tokenFor(ctx, id)),
    );
    maria = await borrowerToken(ctx, SEED.applicant.maria);
    joel = await borrowerToken(ctx, SEED.applicant.joel);
  });
  beforeEach(async () => {
    await resetCases(ctx.ds);
    await esignMode('NORMAL');
  });
  afterAll(async () => {
    await esignMode('NORMAL');
    await resetCases(ctx.ds);
    await ctx.app.close();
  });

  describe('Send the offer', () => {
    it('Rina sends the offer: OFFER_SENT with an "Offer sent" history row by Rina', async () => {
      const id = await mariaApproved();
      expect(await statusOf(id)).toBe('APPROVED');
      await send(id).expect(200);
      const sv = await staffView(id);
      expect(sv.application.status).toBe('OFFER_SENT');
      expect(sv.history.at(-1)).toMatchObject({ action: 'Offer sent', actorName: 'Rina Aquino', fromStatus: 'APPROVED', toStatus: 'OFFER_SENT' });
    });

    it('Send twice: 409 and no second history row', async () => {
      const id = await mariaOffer();
      const before = (await staffView(id)).history.length;
      const res = await send(id).expect(409);
      expect(res.type).toBe('application/problem+json');
      expect((await staffView(id)).history.length).toBe(before);
    });

    it('Other roles and the borrower cannot send: 403, status unchanged', async () => {
      const id = await mariaApproved();
      await send(id, paolo).expect(403);
      await send(id, marco).expect(403);
      await send(id, maria).expect(403);
      await send(id, leo).expect(403);
      expect(await statusOf(id)).toBe('APPROVED');
    });

    it('Send on a case that is not approved: 409', async () => {
      const id = (await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })).body.id as string;
      await send(id).expect(409);
    });

    it('Offer not sent yet: the borrower sees no offer figures and cannot accept or decline', async () => {
      const id = await mariaApproved();
      const res = (await ctx.http().get(`/portal/applications/${id}`).set(auth(maria)).expect(200)).body;
      expect(res.borrowerStatus.label).toBe('Approved, preparing your offer');
      expect(res.offer).toBeFalsy();
      await accept(id).expect(409);
      await decline(id, {}).expect(409);
      expect(await statusOf(id)).toBe('APPROVED');
    });

    it('Held with no staff exit: 90 days at OFFER_SENT has no SLA breach, and nobody on staff can move it', async () => {
      const id = await mariaOffer();
      await ctx.ds.query(`UPDATE activity_history SET created_at = now() - interval '90 days' WHERE application_id = $1 AND to_status = 'OFFER_SENT'`, [id]).catch(() => undefined);
      const row = (await ctx.http().get('/applications').set(auth(paolo)).expect(200)).body.find((r: { id: string }) => r.id === id);
      expect(row.slaState ?? null).toBeNull();
      for (const t of [paolo, rina, marco, ella]) {
        await accept(id, t).expect(403);
        await decline(id, {}, t).expect(403);
        await sign(id, { acknowledgeDisclosure: true }, key(), t).expect(403);
        await ctx.http().post(`/applications/${id}/withdraw`).set(auth(t)).send({ reason: 'x' }).then((r) => expect([400, 403, 404, 409, 422]).toContain(r.status));
      }
      expect(await statusOf(id)).toBe('OFFER_SENT');
    });
  });

  describe('Offer terms', () => {
    it("Maria's offer matches the figures loan ops would book", async () => {
      const id = await mariaOffer();
      const offer = (await ctx.http().get(`/portal/applications/${id}`).set(auth(maria)).expect(200)).body.offer;
      expect(offer).toMatchObject({ principalCentavos: 15000000, tenorMonths: 24, monthlyRateBps: 120 });
      for (const k of ['processingFeeCentavos', 'installmentCentavos', 'totalInterestCentavos', 'totalRepayableCentavos']) expect(Number.isInteger(offer[k])).toBe(true);
      await signOffer(ctx, id);
      const booked = (await prepare(id).expect(200)).body.bookingRequest;
      expect(booked).toMatchObject({
        amount: offer.principalCentavos, tenorMonths: offer.tenorMonths, monthlyRateBps: offer.monthlyRateBps,
        processingFeeCentavos: offer.processingFeeCentavos, totalInterestCentavos: offer.totalInterestCentavos, totalRepayableCentavos: offer.totalRepayableCentavos,
      });
      expect(Math.floor(booked.totalRepayableCentavos / booked.tenorMonths)).toBe(offer.installmentCentavos);
    });

    it("Joel's counter-offer terms are used, not the requested ones", async () => {
      const id = await joelOffer();
      const res = (await ctx.http().get(`/portal/applications/${id}`).set(auth(joel)).expect(200)).body;
      expect(res.borrowerStatus.label).toBe('Offer ready');
      expect(res.offer).toMatchObject({ principalCentavos: 12000000, tenorMonths: 36 });
      expect(res.amount).toBe(pesos(200_000)); // what he asked for is unchanged
    });
  });

  describe('Accept or decline the offer', () => {
    it('Maria accepts', async () => {
      const id = await mariaOffer();
      const res = await accept(id).expect(200);
      expect(res.body.borrowerStatus.label).toBe('Sign your agreement');
      const sv = await staffView(id);
      expect(sv.application.status).toBe('OFFER_ACCEPTED');
      expect(sv.history.at(-1)).toMatchObject({ action: 'Offer accepted', actorName: 'Maria Santos', actorRole: 'BORROWER', fromStatus: 'OFFER_SENT', toStatus: 'OFFER_ACCEPTED' });
    });

    it('Joel declines with a reason; loan ops cannot prepare booking', async () => {
      const id = await joelOffer();
      const res = await decline(id, { reason: 'Found a better rate' }, joel).expect(200);
      expect(res.body.borrowerStatus.label).toBe('Offer declined');
      expect(await statusOf(id)).toBe('OFFER_DECLINED');
      const [row] = await ctx.ds.query('SELECT offer_decline_reason FROM application WHERE id = $1', [id]);
      expect(row.offer_decline_reason).toBe('Found a better rate');
      expect((await staffView(id)).history.at(-1)).toMatchObject({ action: 'Offer declined', fromStatus: 'OFFER_SENT', toStatus: 'OFFER_DECLINED' });
      await prepare(id).expect(409);
      await accept(id, joel).expect(409); // terminal
    });

    it('Decline without a reason is allowed', async () => {
      const id = await mariaOffer();
      await decline(id, {}).expect(200);
      expect(await statusOf(id)).toBe('OFFER_DECLINED');
    });

    it('Accept twice: 409, nothing changes', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      const res = await accept(id).expect(409);
      expect(res.type).toBe('application/problem+json');
      await decline(id, {}).expect(409);
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
    });

    it('Staff cannot accept or decline for the borrower: 403', async () => {
      const id = await mariaOffer();
      await accept(id, marco).expect(403);
      await decline(id, {}, paolo).expect(403);
      expect(await statusOf(id)).toBe('OFFER_SENT');
    });

    it('Accept on a case that is not an open offer: 409', async () => {
      const id = (await createApplicationWithDocs(ctx, paolo, { applicantId: SEED.applicant.joel, amount: pesos(200_000), tenorMonths: 36 })).body.id as string;
      await accept(id, joel).expect(409);
    });
  });

  describe('Agreement and disclosure', () => {
    it('Agreement is available on OFFER_ACCEPTED with figures that match the offer, and 409 on APPROVED', async () => {
      const id = await mariaOffer();
      await agreement(id).expect(409);
      await accept(id).expect(200);
      const res = (await agreement(id).expect(200)).body;
      expect(res.documentHash).toMatch(/^[0-9a-f]{64}$/);
      expect(res.html).toContain('₱150,000.00');
      expect(res.html).toContain('24 months');
      expect(res.html).toContain('Maria Santos');
      expect(res.disclosure.length).toBeGreaterThan(0);
      // Deterministic: the same case renders the same bytes.
      expect((await agreement(id).expect(200)).body.documentHash).toBe(res.documentHash);
    });

    it("Another borrower cannot read the agreement: 404", async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await agreement(id, joel).expect(404);
    });

    it('Sign without acknowledgement: 422 and the case stays OFFER_ACCEPTED', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await sign(id, { acknowledgeDisclosure: false }).expect(422);
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
      expect(await certRows(id)).toHaveLength(0);
      expect(await callRows()).toHaveLength(0);
    });
  });

  describe('E-sign the agreement', () => {
    it('Maria signs: SIGNED, certificate stored with the agreement hash, history', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      const hash = (await agreement(id).expect(200)).body.documentHash;
      const res = await sign(id).expect(200);
      expect(res.body.borrowerStatus.label).toBe('Signed, preparing your loan');
      expect(res.body.certificate).toMatchObject({ documentHash: hash });
      expect(res.body.certificate.envelopeId).toMatch(/^SIM-ENV-/);
      const [row] = await certRows(id);
      expect(row).toMatchObject({ signer_applicant_id: SEED.applicant.maria, signer_name: 'Maria Santos', channel: 'PORTAL', terms_version: '2026-11', document_hash: hash });
      const sv = await staffView(id);
      expect(sv.application.status).toBe('SIGNED');
      expect(sv.history.at(-1)).toMatchObject({ action: 'Agreement signed', actorName: 'Maria Santos', fromStatus: 'OFFER_ACCEPTED', toStatus: 'SIGNED' });
      // The certificate is shown on the staff case page and in the portal response, with the same figures.
      expect(sv.signatureCertificate).toMatchObject({ envelopeId: row.envelope_id, documentHash: hash, signerName: 'Maria Santos' });
      expect(sv.signatureCertificate.signedAt).toBeTruthy();
      const portal = (await ctx.http().get(`/portal/applications/${id}`).set(auth(maria)).expect(200)).body;
      expect(portal.certificate).toMatchObject({ envelopeId: row.envelope_id, documentHash: hash });
      expect(portal.certificate.signedAt).toBeTruthy();
      // The agreement still reads the same after signing, and its hash equals the certificate's.
      expect((await agreement(id).expect(200)).body.documentHash).toBe(hash);
      expect(await callRows('OK')).toHaveLength(1);
    });

    it('Double-click sign with the same key: both 200, one certificate, one e-sign call', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      const before = sim().callCount;
      const k = key();
      const [a, b] = [await sign(id, { acknowledgeDisclosure: true }, k).expect(200), await sign(id, { acknowledgeDisclosure: true }, k).expect(200)];
      expect(b.body.certificate).toEqual(a.body.certificate);
      expect(await certRows(id)).toHaveLength(1);
      expect(sim().callCount - before).toBe(1);
      expect(await callRows()).toHaveLength(1);
    });

    it('Concurrent sign requests with the same key produce one certificate', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      const k = key();
      const results = await Promise.all([sign(id, { acknowledgeDisclosure: true }, k), sign(id, { acknowledgeDisclosure: true }, k)]);
      expect(results.map((r) => r.status).filter((s) => s === 200).length).toBeGreaterThanOrEqual(1);
      expect(await certRows(id)).toHaveLength(1);
    });

    it('Missing Idempotency-Key: 400', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await sign(id, { acknowledgeDisclosure: true }, null).expect(400);
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
    });

    it('Wrong status: 409 (APPROVED and already SIGNED with a new key)', async () => {
      const id = await mariaOffer();
      await sign(id).expect(409);
      await accept(id).expect(200);
      await sign(id).expect(200);
      await sign(id).expect(409);
      expect(await certRows(id)).toHaveLength(1);
    });

    it('A certificate cannot be updated or deleted', async () => {
      const id = await mariaOffer();
      await signOffer(ctx, id);
      await expect(ctx.ds.query(`UPDATE signature_certificate SET envelope_id = 'X' WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      await expect(ctx.ds.query(`DELETE FROM signature_certificate WHERE application_id = $1`, [id])).rejects.toThrow(/append-only/);
      expect(await certRows(id)).toHaveLength(1);
    });

    it('Staff cannot sign: 403', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await sign(id, { acknowledgeDisclosure: true }, key(), marco).expect(403);
    });
  });

  describe('E-sign service outage', () => {
    it('Outage: 503, case stays OFFER_ACCEPTED, no certificate, call log OUTAGE; retry after restore with the same key', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await esignMode('OUTAGE');
      const k = key();
      const res = await sign(id, { acknowledgeDisclosure: true }, k).expect(503);
      expect(res.type).toBe('application/problem+json');
      expect(res.body.detail).toBe('E-signature is unavailable. Please try again later.');
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
      expect(await certRows(id)).toHaveLength(1 - 1);
      expect(await callRows('OUTAGE')).toHaveLength(1);
      // A second attempt during the outage is also 503 (the key was not stored as final).
      await sign(id, { acknowledgeDisclosure: true }, k).expect(503);

      await esignMode('NORMAL');
      const ok = await sign(id, { acknowledgeDisclosure: true }, k).expect(200);
      expect(ok.body.borrowerStatus.label).toBe('Signed, preparing your loan');
      expect(await statusOf(id)).toBe('SIGNED');
      expect(await certRows(id)).toHaveLength(1);
    });

    it('Timeout: 503, call log TIMEOUT, then success once restored', async () => {
      const id = await mariaOffer();
      await accept(id).expect(200);
      await esignMode('TIMEOUT');
      const k = key();
      await sign(id, { acknowledgeDisclosure: true }, k).expect(503);
      expect(await callRows('TIMEOUT')).toHaveLength(1);
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
      await esignMode('NORMAL');
      await sign(id, { acknowledgeDisclosure: true }, k).expect(200);
      expect(await statusOf(id)).toBe('SIGNED');
    }, 30_000);

    it('The e-sign switch is in the integrations console, audited, and tenant-admin only', async () => {
      const list = (await ctx.http().get('/admin/integrations').set(auth(leo)).expect(200)).body.adapters;
      const adapter = list.find((a: { key: string }) => a.key === 'e-sign');
      expect(adapter).toMatchObject({ category: 'E-signature', mode: 'NORMAL', status: 'HEALTHY', fallback: 'Borrowers cannot sign; booking waits until restored' });
      expect(adapter.modesAllowed).toEqual(['NORMAL', 'OUTAGE', 'TIMEOUT']);
      await ctx.http().put('/simulators/e-sign').set(auth(paolo)).send({ mode: 'OUTAGE' }).expect(403);
      await ctx.http().put('/simulators/e-sign').set(auth(maria)).send({ mode: 'OUTAGE' }).expect(403);
      await ctx.http().put('/simulators/e-sign').set(auth(leo)).send({ mode: 'BROKEN' }).expect(400);
      await esignMode('OUTAGE');
      const calls = await ctx.http().get('/admin/audit').set(auth(leo)).expect(200);
      expect(JSON.stringify(calls.body)).toContain('e-sign');
    });
  });

  describe('Booking gate', () => {
    it('APPROVED and OFFER_ACCEPTED cannot be prepared: 409', async () => {
      const id = await mariaOffer();
      await prepare(id).expect(409);
      await accept(id).expect(200);
      await prepare(id).expect(409);
      expect(await statusOf(id)).toBe('OFFER_ACCEPTED');
    });

    it('F1 and F2 prepare after signing', async () => {
      const m = await mariaOffer();
      await signOffer(ctx, m);
      const prepared = (await prepare(m).expect(200)).body;
      expect(prepared.application.status).toBe('PENDING_CHECKER');
      expect(prepared.history.at(-1)).toMatchObject({ action: 'Booking prepared', fromStatus: 'SIGNED', toStatus: 'PENDING_CHECKER' });

      const j = await joelOffer();
      await signOffer(ctx, j, SEED.applicant.joel);
      const joelPrepared = (await prepare(j).expect(200)).body;
      expect(joelPrepared.bookingRequest).toMatchObject({ amount: 12000000, tenorMonths: 36, grade: 'C' });
    });

    it('Prepare, then confirm, completes the loan end to end', async () => {
      const id = await mariaOffer();
      await signOffer(ctx, id);
      await prepare(id).expect(200);
      const done = (await check(id, { action: 'CONFIRM' }).expect(200)).body;
      expect(done.application.status).toBe('DISBURSED');
    });

    it('A missing document no longer blocks preparing after signing', async () => {
      const id = await mariaOffer();
      await signOffer(ctx, id);
      await ctx.ds.query('DELETE FROM document WHERE application_id = $1', [id]);
      const res = await prepare(id).expect(200);
      expect(JSON.stringify(res.body)).toContain('Not on file');
      expect(await statusOf(id)).toBe('PENDING_CHECKER');
    });

    it('A committee-approved case books at grade E after signing', async () => {
      await ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode: 'OUTAGE' }).expect(200);
      const id = await mariaApproved();
      await ctx.http().put('/simulators/credit-bureau').set(auth(leo)).send({ mode: 'NORMAL' }).expect(200);
      await ctx.http().post(`/applications/${id}/recommendation`).set(auth(paolo)).send({ action: 'APPROVE', reasonCode: 'RR_INCOME_VERIFIED' }).expect(200);
      await ctx.http().post(`/applications/${id}/committee`).set(auth(rina)).send({ note: 'No bureau score; needs committee' }).expect(200);
      await ctx.http().post(`/applications/${id}/committee/votes`).set(auth(jose)).send({ vote: 'APPROVE' }).expect(200);
      await ctx.http().post(`/applications/${id}/committee/votes`).set(auth(mariaStaff)).send({ vote: 'APPROVE' }).expect(200);
      expect(await statusOf(id)).toBe('APPROVED');
      await prepare(id).expect(409); // approval alone is no longer enough
      await signOffer(ctx, id);
      const booked = (await prepare(id).expect(200)).body.bookingRequest;
      expect(booked.grade).toBe('E');
    });

    it('Supervisor reject returns to SIGNED, certificate unchanged, Marco prepares again', async () => {
      const id = await mariaOffer();
      await signOffer(ctx, id);
      const before = (await certRows(id))[0];
      await prepare(id).expect(200);
      const rejected = (await check(id, { action: 'REJECT', note: 'Amount does not match' }).expect(200)).body;
      expect(rejected.application.status).toBe('SIGNED');
      expect(rejected.history.at(-1)).toMatchObject({ action: 'Booking rejected', fromStatus: 'PENDING_CHECKER', toStatus: 'SIGNED' });
      const after = (await certRows(id))[0];
      expect(after).toEqual(before);
      const again = (await prepare(id).expect(200)).body;
      expect(again.history.at(-1)).toMatchObject({ action: 'Booking prepared', fromStatus: 'SIGNED', toStatus: 'PENDING_CHECKER' });
    });

    it('The booking workspace lists only SIGNED cases as ready', async () => {
      const a = await mariaOffer();
      const ws0 = (await ctx.http().get('/booking/workspace').set(auth(marco)).expect(200)).body;
      expect(ws0.counts.readyToBook).toBe(0);
      await signOffer(ctx, a);
      const ws = (await ctx.http().get('/booking/workspace').set(auth(marco)).expect(200)).body;
      expect(ws.counts.readyToBook).toBe(1);
      expect(ws.readyToBook.map((r: { applicationId: string }) => r.applicationId)).toEqual([a]);
    });
  });

  describe('Status filter and withdrawal', () => {
    it('The list filter accepts OFFER_ACCEPTED, OFFER_DECLINED and SIGNED', async () => {
      const signed = await mariaOffer();
      await signOffer(ctx, signed);
      const accepted = await mariaOffer();
      await accept(accepted).expect(200);
      const declined = await mariaOffer();
      await decline(declined, {}).expect(200);
      const ids = async (status: string) =>
        (await ctx.http().get(`/applications?status=${status}`).set(auth(paolo)).expect(200)).body.map((a: { id: string }) => a.id);
      expect(await ids('SIGNED')).toEqual([signed]);
      expect(await ids('OFFER_ACCEPTED')).toEqual([accepted]);
      expect(await ids('OFFER_DECLINED')).toEqual([declined]);
    });

    it('Withdraw on APPROVED, OFFER_ACCEPTED or SIGNED: 409', async () => {
      const open = await mariaOffer();
      const accepted = await mariaOffer();
      await accept(accepted).expect(200);
      const signed = await mariaOffer();
      await signOffer(ctx, signed);
      for (const id of [open, accepted, signed]) {
        const before = await statusOf(id);
        await ctx.http().post(`/applications/${id}/withdraw`).set(auth(paolo)).send({}).expect(409);
        expect(await statusOf(id)).toBe(before);
      }
    });
  });
});
