import { getApplication, getCaseSla, getLoanOfficers, getMe, getSimulatorModes } from '@/lib/api';
import { buildCreditMemo } from '@/lib/credit-memo';
import { ActivityCard } from '@/components/case/activity-card';
import { BureauCard } from '@/components/case/bureau-card';
import { CaseHeader } from '@/components/case/case-header';
import { ChecksCard } from '@/components/case/checks-card';
import { DecisionSummaryCard } from '@/components/case/decision-summary-card';
import { DocumentsCard } from '@/components/case/documents-card';
import { LoanAccountCard } from '@/components/case/loan-account-card';
import { LoanRequestCard } from '@/components/case/loan-request-card';
import { NextActionCard } from '@/components/case/next-action-card';
import { OutcomeBanner } from '@/components/case/outcome-banner';
import { RelationshipCard } from '@/components/case/relationship-card';
import { ReviewHistoryCard } from '@/components/case/review-history-card';
import { RuleResultsCard } from '@/components/case/rule-results-card';
import { StageTracker } from '@/components/case/stage-tracker';
import { replacedTerms } from '@/lib/review';
import { BreadcrumbTail } from '@/components/site-header/breadcrumbs';

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ application: a, bookingChecklist, documents, applicant, product, history, decision, reviewActions, approvedTerms, committee, bookingRequest, loanAccount, schedule, disbursement, openInformationRequest, informationRequests, assignedOfficer }, me, simulators] = await Promise.all([
    getApplication(id),
    getMe(),
    getSimulatorModes(),
  ]);
  const sla = await getCaseSla(a.id, a.reference);
  // Only a loan officer on a case that can still be reassigned needs the picker (the API refuses everyone else).
  const officers =
    me.role === 'LOAN_OFFICER' && (a.status === 'REFERRED' || a.status === 'INFO_REQUESTED') ? await getLoanOfficers() : [];

  return (
    <div className="space-y-5">
      <BreadcrumbTail reference={a.reference} />
      <CaseHeader application={a} product={product} decision={decision} fullName={applicant.fullName} sla={sla} />
      <StageTracker status={a.status} history={history} />
      <OutcomeBanner decision={decision} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_640px]">
        <div className="min-w-0 space-y-5">
          <DecisionSummaryCard decision={decision} />
          <RuleResultsCard decision={decision} />
          <div className="grid gap-5 md:grid-cols-2">
            <BureauCard decision={decision} />
            <RelationshipCard decision={decision} applicant={applicant} />
          </div>
          <ChecksCard decision={decision} />
          <ReviewHistoryCard actions={reviewActions} approvedTerms={approvedTerms} />
          <LoanAccountCard bookingRequest={bookingRequest} loanAccount={loanAccount} schedule={schedule} disbursement={disbursement} />
        </div>
        <div className="min-w-0 space-y-5">
          <LoanRequestCard amount={a.amount} tenorMonths={a.tenorMonths} grade={decision?.grade ?? null} replacement={replacedTerms(reviewActions, approvedTerms)} />
          <NextActionCard
            applicationId={a.id}
            role={me.role}
            status={a.status}
            grade={decision?.grade ?? null}
            score={decision?.score ?? null}
            requested={{ amount: a.amount, tenorMonths: a.tenorMonths }}
            bookingRequest={bookingRequest}
            bookingChecklist={bookingChecklist}
            simulators={simulators}
            creditMemo={buildCreditMemo({ application: a, applicant, decision })}
            openInformationRequest={openInformationRequest}
            assignedOfficer={assignedOfficer}
            officers={officers}
            latestReview={reviewActions[reviewActions.length - 1] ?? null}
            approvedTerms={approvedTerms}
            documentOptions={product.requiredDocuments.filter((r) => !documents.some((d) => d.type === r.type)).map((r) => r.label)}
            committee={committee && { approvals: committee.approvals, quorum: committee.quorum }}
          />
          <DocumentsCard documents={documents} suggested={product.requiredDocuments} requests={informationRequests} />
          <ActivityCard history={history} />
        </div>
      </div>
    </div>
  );
}
