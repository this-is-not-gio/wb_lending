/** The single synthetic tenant. Configuration, not data: changing it needs a restart. */
export const TENANT = {
  name: process.env.TENANT_NAME ?? process.env.BANK_NAME ?? 'Kalinaw Bank',
  region: 'Manila (Asia/Manila)',
  currency: 'PHP',
  languages: ['en', 'fil'],
  holidayCalendar: 'PH 2026 BSP calendar',
} as const;

export const MODULE_INFO: Record<string, { label: string; description: string }> = {
  COLLECTIONS: { label: 'Collections', description: 'Delinquent-loan queue, promises to pay, restructuring and write-offs.' },
  EMAIL_INTAKE: { label: 'Email and file intake', description: 'Batch import of applications from email and CSV files.' },
};
