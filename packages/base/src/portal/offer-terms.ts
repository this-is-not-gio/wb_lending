import { Application } from '../application/application.entity';
import { approvedTerms } from '../application/application.service';
import { manilaToday } from '../booking/booking.service';
import { addMonths, price } from '../booking/schedule/pricing';
import { DecisionRecord } from '../decisioning/decision-record.entity';
import type { OfferTerms } from './agreement';

/**
 * Offer terms computed on read from the approved terms and the grade's pricing (design D7), through the same
 * price() that booking uses, so the offer, the agreement and the booking request always agree. Null when there are none.
 */
export function offerTermsOf(app: Application, decision: DecisionRecord | null): OfferTerms | null {
  const terms = approvedTerms(app, decision);
  if (!terms) return null;
  const p = price(terms.amount, terms.tenorMonths, terms.grade);
  return {
    principalCentavos: p.principalCentavos,
    tenorMonths: p.tenorMonths,
    monthlyRateBps: p.monthlyRateBps,
    processingFeeCentavos: p.processingFeeCentavos,
    installmentCentavos: p.installmentCentavos,
    totalInterestCentavos: p.totalInterestCentavos,
    totalRepayableCentavos: p.totalRepayableCentavos,
    firstDueDate: addMonths(manilaToday(), 1),
  };
}
