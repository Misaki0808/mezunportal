import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CURRENT_CONSENT_VERSIONS,
  consentVersionSchema,
  type ConsentDocument,
} from '@/contracts/privacy';
import messages from '../../messages/tr.json';

type Section = {
  title: string;
  body?: string;
  items?: Record<string, string>;
  noticeLink?: string;
};

const drafts = readFileSync(new URL('../../docs/legal-drafts.md', import.meta.url), 'utf8');
const documents = messages.privacyScreens.documents;

const draftTitles = {
  PRIVACY_NOTICE: '§1 Aydınlatma metni',
  CROSS_BORDER_TRANSFER: '§2 Yurt dışına aktarım açık rızası',
  TERMS_OF_USE: '§3 Kullanım şartları',
  JOB_SEEKER_VISIBILITY: '§4 Staj arayan olarak görünürlük açık rızası',
  PROFILE_PHOTO_VISIBILITY: 'Profil fotoğrafı görünürlüğü açık rızası',
  JOB_SEEKER_COMPANY_VISIBILITY: 'Firma hesaplarına aday kartı görünürlüğü',
} satisfies Record<ConsentDocument, string>;

// K-03: veri sorumlusu proje sahibidir. Bütün e-posta adresleri herkese açık platform hesabına aittir.
const PLATFORM_ACCOUNT = 'mezunportal.iu@gmail.com';
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
const addressesIn = (text: string) => [...text.matchAll(EMAIL)].map((match) => match[0]);
const normalizeSpace = (text: string) => text.replace(/\s+/g, ' ').trim();

describe('hukuki metinler', () => {
  it.each(Object.keys(draftTitles) as ConsentDocument[])(
    '%s taslağı, ekran ve sürüm kaydıyla aynı',
    (key) => {
      const sectionStart = `## ${draftTitles[key]}\n`;
      const matchingDraft = drafts.split(sectionStart)[1]?.split('\n## ')[0] ?? '';
      const parts = Object.values(documents[key].sections) as Section[];
      expect(normalizeSpace(matchingDraft)).toBe(
        normalizeSpace(
          [
            `Sürüm \`${CURRENT_CONSENT_VERSIONS[key]}\`. Hoca ve hukuk onayı bekleniyor.`,
            ...parts.flatMap(({ title, body, items, noticeLink }) => [
              `### ${title}`,
              body ?? '',
              ...Object.values(items ?? {}).map((item) => `- ${item}`),
              noticeLink ? `[${noticeLink}](#aydinlatma-metni)` : '',
            ]),
          ].join('\n'),
        ),
      );
      expect(consentVersionSchema.safeParse(CURRENT_CONSENT_VERSIONS[key]).success).toBe(true);
    },
  );

  it('K-03: gerçek kişi olan veri sorumlusu ile işletenin adı eşleşir, başvuru platform hesabınadır', () => {
    const notice = documents.PRIVACY_NOTICE.sections;
    const controller = /^(?<name>\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)+) \(gerçek kişi\b/u.exec(
      notice.section1.body,
    )?.groups?.name;
    expect(controller).toBeTruthy();
    expect(addressesIn(notice.section1.body)).toEqual([PLATFORM_ACCOUNT]);
    expect(addressesIn(notice.section8.body)).toEqual([PLATFORM_ACCOUNT]);
    expect(documents.TERMS_OF_USE.sections.section1.body).toContain(
      `Platformu işleten ${controller}`,
    );
    expect(documents.JOB_SEEKER_VISIBILITY.sections.section4.body).toContain('aydınlatma metninde');
  });

  it('katalogda ve taslakta kişisel adres veya K-03 yer tutucusu bulunmaz', () => {
    for (const text of [JSON.stringify(messages), drafts]) {
      expect(text).not.toContain('[K-03');
      const addresses = addressesIn(text);
      expect(addresses.length).toBeGreaterThan(0);
      expect(new Set(addresses)).toEqual(new Set([PLATFORM_ACCOUNT]));
    }
  });
});
