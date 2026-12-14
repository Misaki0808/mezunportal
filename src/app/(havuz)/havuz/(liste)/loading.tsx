import { PageSkeleton } from '@/components/ui';

/** Liste iskeleti soru ayrıntısından önce akıtılmaz. Ayrıntı rotasının HTTP 404 kodu korunur. */
export default function Loading() {
  return <PageSkeleton />;
}
