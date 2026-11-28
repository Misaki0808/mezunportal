/**
 * Mesaj metni yardımcıları (kart 582; saf, istemci ve sunucu paylaşır).
 *
 * Yalnız `https://` bağlantıları tıklanabilir olur; başka şema (http, javascript, mailto…) ve kimlik bilgisi taşıyan adresler düz
 * metin kalır. Ekran bağlantıyı `rel="noopener noreferrer nofollow"` ile çizer; metin HTML olarak ASLA yorumlanmaz.
 */
export type MessageTextSegment =
  { type: 'text'; text: string } | { type: 'link'; href: string; text: string };

const CANDIDATE = /https:\/\/[^\s<>"'`]+/giu;
/** Cümle sonu noktalaması bağlantıya dahil değildir; kapanış parantezi yalnız açılışı yoksa atılır (…/Foo_(bar) korunur). */
function trimCandidate(raw: string): string {
  let value = raw;
  for (;;) {
    const last = value.at(-1);
    if (last === undefined) return value;
    if (/[.,;:!?'"\]}]/u.test(last)) value = value.slice(0, -1);
    else if (last === ')' && value.split(')').length > value.split('(').length)
      value = value.slice(0, -1);
    else return value;
  }
}

function safeHttpsHref(candidate: string): string | null {
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !url.hostname) return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Metni düz metin ve güvenli `https://` bağlantı parçalarına böler; parçaların birleşimi özgün metne eşittir. */
export function splitMessageText(text: string): MessageTextSegment[] {
  const segments: MessageTextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(CANDIDATE)) {
    const start = match.index;
    const candidate = trimCandidate(match[0]);
    const href = safeHttpsHref(candidate);
    if (!href) continue;
    if (start > cursor) segments.push({ type: 'text', text: text.slice(cursor, start) });
    segments.push({ type: 'link', href, text: candidate });
    cursor = start + candidate.length;
  }
  if (cursor < text.length) segments.push({ type: 'text', text: text.slice(cursor) });
  return segments;
}

/** Liste satırı özeti: kod noktalarına göre kısaltır, satır sonlarını boşluğa çevirir. */
export function messagePreview(body: string, max = 80): string {
  const flat = body.replace(/\s+/gu, ' ').trim();
  const chars = Array.from(flat);
  return chars.length <= max ? flat : `${chars.slice(0, max - 1).join('')}…`;
}
