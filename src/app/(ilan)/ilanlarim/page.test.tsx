import type { ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ actor: vi.fn(), list: vi.fn() }));
vi.mock('@/server/permissions', () => ({ requireVerifiedMember: mocks.actor }));
vi.mock('@/server/actions/job-postings', () => ({
  listMyJobPostings: mocks.list,
  closeJobPosting: vi.fn(),
}));

import MyPostingsPage from './page';

afterEach(() => vi.useRealTimers());

it('Düzenle kapsamını taslağın bölümünde sunucunun yazarlık kuralıyla hesaplar', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-29T09:00:00Z'));
  const common = {
    role: 'STUDENT',
    verificationStatus: 'VERIFIED',
    endedAt: null,
    classOffset: 0,
  };
  mocks.actor.mockResolvedValue({
    facts: {
      memberships: [
        { ...common, departmentId: 'lower', entryYear: 2025 },
        { ...common, departmentId: 'upper', entryYear: 2023 },
      ],
    },
  });
  mocks.list.mockResolvedValue({ ok: true, data: { items: [], nextCursor: null } });
  const result = (await MyPostingsPage()) as ReactElement<{
    canPost: boolean;
    editableDepartmentIds: string[];
  }>;
  expect(result.props.canPost).toBe(true);
  expect(result.props.editableDepartmentIds).toEqual(['upper']);
});
