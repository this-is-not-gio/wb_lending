import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser, Role, UnprocessableProblem } from '@wb-lending/core';
import { DocumentType } from './document-type';
import { DocumentFile } from './document.entity';
import { sanitizeFileName, sniffContentType } from './sniff';

export interface DocumentSummary {
  id: string;
  type: string;
  fileName: string;
  sizeBytes: number;
  contentType: string;
  uploadedAt: Date;
}

@Injectable()
export class DocumentService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async upload(type: DocumentType, file: { originalname: string; buffer: Buffer }, actor: AuthUser): Promise<DocumentSummary> {
    const contentType = sniffContentType(file.buffer);
    if (!contentType) throw new UnprocessableProblem('Only PDF, JPG or PNG files are accepted.');
    const repo = this.ds.getRepository(DocumentFile);
    const saved = await repo.save(
      repo.create({
        type,
        fileName: sanitizeFileName(file.originalname),
        contentType,
        sizeBytes: file.buffer.length,
        content: file.buffer,
        uploadedById: actor.id,
        uploadedByApplicantId: actor.role === Role.BORROWER ? actor.id : null,
        applicationId: null,
      }),
    );
    return { id: saved.id, type: saved.type, fileName: saved.fileName, sizeBytes: saved.sizeBytes, contentType: saved.contentType, uploadedAt: saved.uploadedAt };
  }

  async content(id: string): Promise<DocumentFile | null> {
    return this.ds.getRepository(DocumentFile).findOne({
      where: { id },
      select: { id: true, fileName: true, contentType: true, content: true },
    });
  }
}
