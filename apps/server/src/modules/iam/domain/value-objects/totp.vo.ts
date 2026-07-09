import { createHmac } from 'crypto';

function base32Decode(base32: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = base32.toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
  let bits = '';
  for (let i = 0; i < clean.length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) {
      throw new Error(`Invalid base32 character: ${clean[i]}`);
    }
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

export function generateTOTP(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const buffer = Buffer.alloc(8);
  let tmp = counter;
  // Write counter as 64-bit big-endian integer
  for (let i = 7; i >= 0; i--) {
    buffer[i] = tmp & 0xff;
    tmp = Math.floor(tmp / 256);
  }
  const hmac = createHmac('sha1', key).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const codeVal = code % 1000000;
  return codeVal.toString().padStart(6, '0');
}

export function verifyTOTP(token: string, secretBase32: string): boolean {
  const now = Math.floor(Date.now() / 1000 / 30);
  // Verify with window skew of +/- 1
  for (let i = -1; i <= 1; i++) {
    if (generateTOTP(secretBase32, now + i) === token) {
      return true;
    }
  }
  return false;
}

export function generateSecretBase32(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let result = '';
  // Generate a random 16-character (80-bit) base32 secret key
  const randomBytes = createHmac('sha1', Math.random().toString())
    .update(Date.now().toString())
    .digest();
  for (let i = 0; i < 16; i++) {
    result += alphabet[randomBytes[i % randomBytes.length] % alphabet.length];
  }
  return result;
}
