import { ApplicationStatus } from '../application/application.entity';

export interface BorrowerStatus {
  label: string;
  nextAction: string;
}

const IN_REVIEW = 'We are reviewing your application. No action is needed from you.';
const PREPARING = 'We are preparing your loan. No action is needed from you.';
export const DECLINED_MESSAGE = 'We are unable to approve this application at this time.';

/** Backend-owned mapping from the internal status to what a borrower may see (design D6). Anything unmapped is "In progress". */
const MAP: Record<string, BorrowerStatus> = {
  [ApplicationStatus.SUBMITTED]: { label: 'Submitted', nextAction: 'We have received your application and are checking it.' },
  [ApplicationStatus.REFERRED]: { label: 'In review', nextAction: IN_REVIEW },
  [ApplicationStatus.PENDING_APPROVAL]: { label: 'In review', nextAction: IN_REVIEW },
  [ApplicationStatus.PENDING_COMMITTEE]: { label: 'In review', nextAction: IN_REVIEW },
  [ApplicationStatus.INFO_REQUESTED]: { label: 'Action needed', nextAction: 'Please send the information we asked for.' },
  [ApplicationStatus.APPROVED]: {
    label: 'Approved, preparing your offer',
    nextAction: 'Your application is approved. We are preparing your offer. No action is needed from you.',
  },
  [ApplicationStatus.OFFER_SENT]: { label: 'Offer ready', nextAction: 'Review your offer, then accept or decline it.' },
  [ApplicationStatus.OFFER_ACCEPTED]: { label: 'Sign your agreement', nextAction: 'Review your loan agreement and sign it.' },
  [ApplicationStatus.SIGNED]: { label: 'Signed, preparing your loan', nextAction: PREPARING },
  [ApplicationStatus.PENDING_CHECKER]: { label: 'Signed, preparing your loan', nextAction: PREPARING },
  [ApplicationStatus.DISBURSED]: { label: 'Disbursed', nextAction: 'Your loan has been disbursed.' },
  [ApplicationStatus.DECLINED]: { label: 'Not approved', nextAction: DECLINED_MESSAGE },
  [ApplicationStatus.OFFER_DECLINED]: { label: 'Offer declined', nextAction: 'You declined this offer. No further action is needed.' },
  [ApplicationStatus.WITHDRAWN]: { label: 'Withdrawn', nextAction: 'This application was withdrawn.' },
};

export function toBorrowerStatus(status: string): BorrowerStatus {
  return Object.prototype.hasOwnProperty.call(MAP, status)
    ? MAP[status]
    : { label: 'In progress', nextAction: 'We are working on your application.' };
}
