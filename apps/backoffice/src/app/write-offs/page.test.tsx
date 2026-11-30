import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/actions', () => ({ approveWriteOff: vi.fn(), rejectWriteOff: vi.fn() }));
const getWriteOffs = vi.fn();
vi.mock('@/lib/api', () => ({ getWriteOffs: (s: string) => getWriteOffs(s) }));

import WriteOffsApprovalPage from './page';

const off = Object.assign(new Error('off'), { problem: { status: 404, type: '/problems/module-disabled' } });

describe('WriteOffsApprovalPage', () => {
  it('shows the notice when Collections is off', async () => {
    getWriteOffs.mockRejectedValue(off);
    expect(renderToStaticMarkup(await WriteOffsApprovalPage())).toContain('This module is turned off.');
  });

  it('other errors still propagate', async () => {
    getWriteOffs.mockRejectedValue(new Error('boom'));
    await expect(WriteOffsApprovalPage()).rejects.toThrow('boom');
  });
});
