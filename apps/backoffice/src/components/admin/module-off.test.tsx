// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getCollectionsSummary = vi.fn();
const getCollectionsQueue = vi.fn();

const { MockApiError } = vi.hoisted(() => ({
  MockApiError: class extends Error {
    constructor(public problem: { status: number; type?: string; detail?: string }) {
      super(problem.detail);
    }
  },
}));

vi.mock('@/lib/api', () => ({
  ApiError: MockApiError,
  getCollectionsSummary: () => getCollectionsSummary(),
  getCollectionsQueue: () => getCollectionsQueue(),
}));

import CollectionsPage from '@/app/collections/page';
import { withModuleOff } from '@/lib/module';

const NOTICE = 'This module is turned off. Ask your tenant administrator to turn it on.';

afterEach(cleanup);

describe('Disabled module page', () => {
  it('Collections page while off shows the notice', async () => {
    const off = new MockApiError({ status: 404, type: '/problems/module-disabled', detail: 'This module is turned off.' });
    getCollectionsSummary.mockRejectedValue(off);
    getCollectionsQueue.mockRejectedValue(off);
    render(<>{await CollectionsPage()}</>);
    expect(screen.getByText(NOTICE)).toBeTruthy();
  });

  it('any other error still reaches the error boundary', async () => {
    const page = withModuleOff(async () => {
      throw new MockApiError({ status: 500, type: 'https://httpstatuses.io/500' });
    });
    await expect(page()).rejects.toBeInstanceOf(MockApiError);
  });

  it('a normal page renders unchanged', async () => {
    const page = withModuleOff(async () => <p>hello</p>);
    render(<>{await page()}</>);
    expect(screen.getByText('hello')).toBeTruthy();
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});
