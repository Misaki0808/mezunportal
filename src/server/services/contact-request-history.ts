import 'server-only';
import messages from '../../../messages/tr.json';

export const DELETED_CANDIDATE_TITLE = messages.privacyScreens.deletedCandidate;
export const ERASED_PERSONAL_TEXT = messages.privacyScreens.erasedPersonalText;

type StoredOrigin = {
  source: 'PROFILE' | 'JOB_POSTING' | 'SEEKER_PROFILE';
  sourceTitle: string | null;
  sourceOrganization: string | null;
};

/** Eski satırlarda da silinmiş hedefin kişisel metni ekrana veya döküme çıkmaz. */
export function contactRequestOrigin(row: StoredOrigin, targetDeleted = false) {
  const { source, sourceTitle, sourceOrganization } = row;
  if (source === 'PROFILE' || sourceTitle === null || sourceOrganization === null) return null;
  return {
    kind: source,
    title: targetDeleted
      ? source === 'SEEKER_PROFILE'
        ? DELETED_CANDIDATE_TITLE
        : ERASED_PERSONAL_TEXT
      : sourceTitle,
    organization:
      targetDeleted && source === 'JOB_POSTING' ? ERASED_PERSONAL_TEXT : sourceOrganization,
  };
}
