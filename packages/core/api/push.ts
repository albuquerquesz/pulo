import { z } from 'zod';

import { PUSH, isAllowedPushEndpoint } from '../config/push';

// Contratos do Web Push (`/api/push/*`). Veja docs/api.md.

/** Base64 seguro para URL, o formato das chaves que o navegador entrega. */
const base64Url = (min: number, max: number) => z.string().min(min).max(max).regex(/^[A-Za-z0-9_-]+$/, 'não é base64url');

/** O que `PushSubscription.toJSON()` devolve (menos o `expirationTime`, que a API ignora). */
export const pushSubscribeBodySchema = z.strictObject({
  endpoint: z
    .string()
    .max(PUSH.endpointMaxChars)
    .refine(isAllowedPushEndpoint, { message: 'endereço de push não reconhecido' }),
  keys: z.strictObject({
    // P-256 sem compressão: 65 bytes, 87 caracteres. `auth`: 16 bytes, 22 caracteres.
    p256dh: base64Url(80, 100),
    auth: base64Url(16, 32),
  }),
});
export type PushSubscribeBody = z.infer<typeof pushSubscribeBodySchema>;

/** Remover o aparelho que está usando: o app sabe o `endpoint`, não o id. */
export const pushEndpointQuerySchema = z.object({ endpoint: z.string().max(PUSH.endpointMaxChars) });

/** Como a API mostra um aparelho: nunca devolve o endereço nem as chaves. */
export const pushDeviceSchema = z.object({
  id: z.string(),
  userAgent: z.string().nullable(),
  createdAt: z.number().int(),
  lastSeenAt: z.number().int(),
});
export type PushDevice = z.infer<typeof pushDeviceSchema>;
