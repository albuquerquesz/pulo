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

// ---------- Preferências: canal por tipo de aviso e horário de silêncio ----------

const minutoDoDia = z.number().int().min(0).max(1439);

/** Horário de silêncio, em minutos desde 00:00 no fuso da pessoa. Pode atravessar a meia-noite (22:00 às 07:00). */
export const pushSilencioSchema = z
  .strictObject({ inicio: minutoDoDia, fim: minutoDoDia })
  .refine((s) => s.inicio !== s.fim, { message: 'o silêncio precisa ter duração' });
export type PushSilencio = z.infer<typeof pushSilencioSchema>;

/**
 * O canal push para cada tipo de aviso. Só liga o canal: o horário de cada lembrete continua onde já está
 * (`habit.reminderMinutes` e `eveningReminder` das preferências). Tudo começa desligado.
 */
export const pushPreferencesSchema = z.object({
  habitos: z.boolean(),
  noite: z.boolean(),
  proposta: z.boolean(),
  /** `null`: sem silêncio próprio. */
  silencio: pushSilencioSchema.nullable(),
});
export type PushPreferences = z.infer<typeof pushPreferencesSchema>;

export const pushPreferencesResponseSchema = z.object({ preferences: pushPreferencesSchema });

export const pushPreferencesPatchSchema = z
  .strictObject({
    habitos: z.boolean().optional(),
    noite: z.boolean().optional(),
    proposta: z.boolean().optional(),
    silencio: pushSilencioSchema.nullable().optional(),
  })
  .refine((patch) => Object.values(patch).some((valor) => valor !== undefined), { message: 'informe ao menos um campo' });
export type PushPreferencesPatch = z.infer<typeof pushPreferencesPatchSchema>;

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = { habitos: false, noite: false, proposta: false, silencio: null };

/** Respostas das rotas, para o cliente conferir o que o servidor devolveu. */
export const pushConfigResponseSchema = z.object({ publicKey: z.string().min(1) });
export const pushDevicesResponseSchema = z.object({ devices: z.array(pushDeviceSchema) });
export const pushDeviceResponseSchema = z.object({ device: pushDeviceSchema });
export const pushTestResponseSchema = z.object({ enviados: z.number().int(), expiradas: z.number().int(), falhas: z.number().int() });
export type PushTestResult = z.infer<typeof pushTestResponseSchema>;
