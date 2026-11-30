import { MigrationInterface, QueryRunner } from 'typeorm';

const BASE = `'SUBMITTED', 'APPROVED', 'REFERRED', 'PENDING_APPROVAL', 'PENDING_COMMITTEE', 'DECLINED', 'PENDING_CHECKER', 'DISBURSED',
                          'INFO_REQUESTED', 'WITHDRAWN', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'SIGNED'`;

/** send-offer: an approver sends the approved offer, holding the case at OFFER_SENT until the borrower acts. */
export class OfferSent1766300000000 implements MigrationInterface {
  name = 'OfferSent1766300000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`ALTER TABLE application ADD CONSTRAINT application_status_check CHECK (status IN (${BASE}, 'OFFER_SENT'))`);
  }

  async down(q: QueryRunner): Promise<void> {
    // A sent-but-unanswered offer goes back to "approved, not sent" so the old constraint can be restored.
    await q.query(`UPDATE application SET status = 'APPROVED' WHERE status = 'OFFER_SENT'`);
    await q.query(`ALTER TABLE application DROP CONSTRAINT application_status_check`);
    await q.query(`ALTER TABLE application ADD CONSTRAINT application_status_check CHECK (status IN (${BASE}))`);
  }
}
