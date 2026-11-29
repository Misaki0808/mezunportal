import type { ReactNode } from 'react';
import { PrivacyGuard } from '@/components/privacy/server-guard';

/** Eski SSS adresleri aynı kimlik ve rıza kapısından yeni Havuz adresine yönlenir. */
export default async function FaqLayout({ children }: { children: ReactNode }) {
  return PrivacyGuard({ children });
}
