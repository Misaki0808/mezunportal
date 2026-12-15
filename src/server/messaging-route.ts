import 'server-only';

import { createHash } from 'node:crypto';

import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';

import { codedValidation, isCodedError } from '@/lib/errors';

import { requireVerifiedMember } from './permissions';
import type { Actor } from './permissions/actor';
import { logUnexpected } from './unexpected-log';

const HEADERS = { 'cache-control': 'private, no-store' } as const;

export async function readMessagingJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw codedValidation('VALIDATION_INVALID');
    throw error;
  }
}

/**
 * Mesajlaşma yenileme uç noktalarının ortak sarmalayıcısı (kart 582): doğrulanmış üye şartı, kodlu hata → durum kodu, önbelleksiz yanıt.
 * Sunucu eylemi değil GET'tir: periyodik yenileme eylem POST'larına karışmaz. Yanıt gövdesine mesaj içeriği hata günlüğüne girmez.
 */
export async function messagingJson(
  source: string,
  run: (userId: string, actor: Actor) => Promise<unknown>,
  conditional?: Request,
): Promise<Response> {
  try {
    const actor = await requireVerifiedMember();
    const payload = await run(actor.userId, actor);
    if (!conditional) return Response.json(payload, { headers: HEADERS });

    // Reauthorize and compute the current view before returning an empty response.
    const body = JSON.stringify(payload);
    const etag = `"${createHash('sha256')
      .update(JSON.stringify([actor.userId, body]))
      .digest('base64url')}"`;
    const headers = { ...HEADERS, etag };
    if (conditional.headers.get('if-none-match') === etag)
      return new Response(null, { status: 304, headers });
    return new Response(body, { headers: { ...headers, 'content-type': 'application/json' } });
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
