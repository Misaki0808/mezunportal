import { splitMessageText } from '@/lib/message-text';

/**
 * Mesaj metni: düz metin olarak çizilir (HTML yorumlanmaz), yalnız `https://` bağlantıları tıklanabilir ve
 * `rel="noopener noreferrer nofollow"` ile yeni sekmede açılır; satır sonları korunur, uzun sözcük kırılır.
 */
export function MessageBody({ text }: { text: string }) {
  return (
    <p className="break-words whitespace-pre-wrap">
      {splitMessageText(text).map((segment, index) =>
        segment.type === 'link' ? (
          <a
            key={index}
            href={segment.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="underline underline-offset-2"
          >
            {segment.text}
          </a>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </p>
  );
}
