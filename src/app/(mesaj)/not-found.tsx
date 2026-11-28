import { ErrorState } from '@/components/ui';

export default function MessagingNotFound() {
  return <ErrorState errorCode="RESOURCE_NOT_FOUND" />;
}
