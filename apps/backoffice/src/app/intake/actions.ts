'use server';
import { revalidatePath } from 'next/cache';
import { ApiError, createEmailBundle as apiCreateEmailBundle, uploadSpreadsheet as apiUploadSpreadsheet } from '@/lib/api';
import type { DraftSummary, EmailBundleBody, IntakeBatch, ProblemDetails } from '@/lib/types';

export type IntakeResult<T> = { ok: true; value: T } | { ok: false; problem: ProblemDetails };

async function run<T>(call: () => Promise<T>): Promise<IntakeResult<T>> {
  try {
    const value = await call();
    revalidatePath('/intake');
    return { ok: true, value };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    throw e; // redirect() signals must propagate
  }
}

/** Forwards the CSV (`file`) to POST /intake/spreadsheets. The API checks the role, file type, size, rows and columns. */
export async function uploadSpreadsheet(formData: FormData): Promise<IntakeResult<IntakeBatch & { drafts: DraftSummary[] }>> {
  return run(() => apiUploadSpreadsheet(formData));
}

/** One draft from an emailed bundle. The API validates the customer, sender, limits and documents. */
export async function createEmailBundle(body: EmailBundleBody): Promise<IntakeResult<{ id: string }>> {
  return run(async () => ({ id: (await apiCreateEmailBundle(body)).id }));
}
