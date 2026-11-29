import { CaseCard } from '@/components/case/case-card';
import { Badge } from '@/components/ui/badge';

export function DocumentsCard() {
  return (
    <CaseCard title="Documents" tag={<Badge variant="secondary">Phase 2</Badge>}>
      <p className="text-sm text-muted-foreground">No documents yet. Document capture is not part of the MVP.</p>
    </CaseCard>
  );
}
