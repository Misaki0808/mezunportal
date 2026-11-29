import { permanentRedirect } from 'next/navigation';
export default async function FaqItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  permanentRedirect(`/havuz/${encodeURIComponent(id)}`);
}
