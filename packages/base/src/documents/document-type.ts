export enum DocumentType {
  GOVERNMENT_ID = 'GOVERNMENT_ID',
  PAYSLIP = 'PAYSLIP',
}

export interface RequiredDocument {
  type: DocumentType;
  label: string;
}

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_APPLICATION = 10;
