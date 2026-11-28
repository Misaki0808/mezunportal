import { describe, expect, it } from 'vitest';

import { messagePreview, splitMessageText } from './message-text';

const join = (text: string) =>
  splitMessageText(text)
    .map((segment) => segment.text)
    .join('');

describe('splitMessageText', () => {
  it('düz metin tek parçadır; boş metin parçasızdır', () => {
    expect(splitMessageText('Merhaba, nasılsın?')).toEqual([
      { type: 'text', text: 'Merhaba, nasılsın?' },
    ]);
    expect(splitMessageText('')).toEqual([]);
  });

  it('https bağlantısı tıklanabilir olur, cümle sonu noktalaması dışarıda kalır', () => {
    expect(splitMessageText('Bak: https://example.com/a?b=1, sonra yaz.')).toEqual([
      { type: 'text', text: 'Bak: ' },
      { type: 'link', href: 'https://example.com/a?b=1', text: 'https://example.com/a?b=1' },
      { type: 'text', text: ', sonra yaz.' },
    ]);
    expect(splitMessageText('(https://example.com/x)')).toEqual([
      { type: 'text', text: '(' },
      { type: 'link', href: 'https://example.com/x', text: 'https://example.com/x' },
      { type: 'text', text: ')' },
    ]);
  });

  it('adresin parçası olan parantez korunur', () => {
    const [link] = splitMessageText('https://example.com/Foo_(bar)').filter(
      (segment) => segment.type === 'link',
    );
    expect(link).toMatchObject({ href: 'https://example.com/Foo_(bar)' });
  });

  it('http, javascript, mailto ve kimlik bilgili adresler düz metin kalır', () => {
    for (const text of [
      'http://example.com',
      'javascript:alert(1)',
      'mailto:a@example.com',
      'https://user:pass@example.com/x',
      'https://',
      'ftp://example.com',
    ]) {
      expect(splitMessageText(text).every((segment) => segment.type === 'text')).toBe(true);
    }
  });

  it('HTML etiketi bağlantıya dönüşmez ve parçalar birleşince özgün metni verir', () => {
    const text = 'a <a href="https://evil.example">x</a> https://ok.example/yol b';
    const segments = splitMessageText(text);
    // Etiket yorumlanmaz: `<a href="` düz metin kalır; metindeki gerçek https adresleri ekranda yazıldığı gibi bağlantı olur.
    expect(segments[0]).toEqual({ type: 'text', text: 'a <a href="' });
    expect(
      segments.filter((segment) => segment.type === 'link').map((segment) => segment.text),
    ).toEqual(['https://evil.example', 'https://ok.example/yol']);
    expect(join(text)).toBe(text);
  });

  it('büyük harfli şema da tek https bağlantısıdır', () => {
    expect(splitMessageText('HTTPS://Example.com/Yol')).toEqual([
      { type: 'link', href: 'https://example.com/Yol', text: 'HTTPS://Example.com/Yol' },
    ]);
  });
});

describe('messagePreview', () => {
  it('satır sonlarını boşluğa çevirir ve kod noktalarına göre kısaltır', () => {
    expect(messagePreview('a\n\n  b')).toBe('a b');
    expect(messagePreview('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`);
    const emoji = '😀'.repeat(20);
    expect(Array.from(messagePreview(emoji, 5))).toHaveLength(5);
  });
});
