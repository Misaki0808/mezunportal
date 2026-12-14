import { notFound } from 'next/navigation';

import { SlotPicker } from '@/components/appointments/slot-picker';
import { ErrorState } from '@/components/ui';
import { bookingPreset } from '@/lib/booking-link';
import { requestMentorSlots } from '@/app/detail-route';
import { requestAppointment } from '@/server/actions/appointment';
import { getMessageTarget } from '@/server/actions/messaging';

export const dynamic = 'force-dynamic';

export default async function RequestAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ mentorId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { mentorId } = await params;
  const result = await requestMentorSlots(mentorId).catch(() => null);
  if (!result) return <ErrorState errorCode="SERVER_UNEXPECTED" />;
  if (!result.ok) {
    if (result.errorCode === 'RESOURCE_NOT_FOUND') notFound();
    return <ErrorState errorCode={result.errorCode} />;
  }
  // Boş durumda ve gönderim sonrasında "Mesaj gönder": yalnız mesajlaşma kuralları izin veriyorsa.
  const target = await getMessageTarget({ targetUserId: mentorId }).catch(() => null);
  const messageMode = target?.ok && target.data.mode !== 'UNAVAILABLE' ? target.data.mode : null;
  return (
    <SlotPicker
      list={result.data}
      request={requestAppointment}
      messageMode={messageMode}
      preset={bookingPreset(await searchParams)}
    />
  );
}
