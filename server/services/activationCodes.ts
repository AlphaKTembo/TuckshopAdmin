import crypto from 'crypto';

// Characters chosen to be unambiguous when spoken or read off a phone
// screen: no 0/O, no 1/I/L. 31 chars = ~3.16e+12 codes, plenty for
// the foreseeable merchant base while keeping codes only 8 long.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Generate an 8-char activation code, formatted as 'XXXX-XXXX'.
 *
 * Uses crypto.randomInt under the hood (rejection-sampled, no modulo
 * bias) so codes are uniformly distributed across the alphabet.
 */
export function generateActivationCode(): string {
  const buf = Array.from({ length: 8 }, () =>
    CODE_ALPHABET.charAt(crypto.randomInt(0, CODE_ALPHABET.length))
  );
  return `${buf.slice(0, 4).join('')}-${buf.slice(4).join('')}`;
}

/**
 * Canonicalise a user-entered code: uppercase, strip whitespace and
 * dashes, then re-insert a single dash in the middle. Returns null if
 * the result isn't exactly 8 chars from the allowed alphabet.
 */
export function normalizeActivationCode(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const stripped = raw.toUpperCase().replace(/[\s-]/g, '');
  if (stripped.length !== 8) return null;
  for (const ch of stripped) {
    if (!CODE_ALPHABET.includes(ch)) return null;
  }
  return `${stripped.slice(0, 4)}-${stripped.slice(4)}`;
}

/**
 * Mask a phone number for display in error messages and 'code sent to
 * ***1234' UI strings. Keeps the last 4 chars visible.
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return phone;
  return `***${digits.slice(-4)}`;
}

/**
 * SMS delivery seam.
 *
 * In production this will fan out to a real SMS gateway (Africa's
 * Talking, Twilio, Vonage, etc.). For now it just logs the code so
 * a developer/agent can read it from the server logs. Keep this
 * function signature stable so the route handler doesn't have to
 * change when we wire the real provider.
 */
export async function sendActivationSms(phone: string, code: string): Promise<void> {
  // eslint-disable-next-line no-console
  console.log(`[sms] activation code for ${maskPhone(phone)} -> ${code}`);
}
