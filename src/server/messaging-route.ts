import 'server-only';

import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';

import { isCodedError } from '@/lib/errors';

import { requireVerifiedMember } from './permissions';
import { logUnexpected } from './unexpected-log';

const HEADERS = { 'cache-control': 'private, no-store' } as const;

/**
 * Mesajlaşma yenileme uç noktalarının ortak sarmalayıcısı (kart 582): doğrulanmış üye şartı, kodlu hata → durum kodu, önbelleksiz yanıt.
 * Sunucu eylemi değil GET'tir: periyodik yenileme eylem POST'larına karışmaz. Yanıt gövdesine mesaj içeriği hata günlüğüne girmez.
 */
export async function messagingJson(
  source: string,
  run: (userId: string) => Promise<unknown>,
): Promise<Response> {
  try {
    const actor = await requireVerifiedMember();
    return Response.json(await run(actor.userId), { headers: HEADERS });
  } catch (error) {
    unstable_rethrow(error);
    if (isCodedError(error))
      return Response.json({ errorCode: error.code }, { status: error.status, headers: HEADERS });
    // Geçersiz sorgu (ör. sayı olmayan `after`): kararlı doğrulama kodu, beklenmedik hata günlüğü değil.
    if (error instanceof ZodError)
      return Response.json({ errorCode: 'VALIDATION_INVALID' }, { status: 422, headers: HEADERS });
    logUnexpected('route', source, error);
    return new Response(null, { status: 500, headers: HEADERS });
  }
}
