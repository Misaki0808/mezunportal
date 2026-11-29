import type { ReactNode } from 'react';
import { PrivacyGuard } from '@/components/privacy/server-guard';

export default async function HavuzLayout({ children }: { children: ReactNode }) {
  return PrivacyGuard({ children });
}
