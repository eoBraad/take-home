import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getEnv } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getEncryptionKey(): Buffer {
  const env = getEnv();
  return Buffer.from(env.CERT_ENCRYPTION_KEY, 'hex');
}

export interface EncryptedData {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function encrypt(plaintext: string): EncryptedData {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });

  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return { ciphertext, iv, authTag };
}

export function decrypt(data: EncryptedData): string {
  const key = getEncryptionKey();
  const decipher = createDecipheriv(ALGORITHM, key, data.iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(data.authTag);

  const plaintext = Buffer.concat([
    decipher.update(data.ciphertext),
    decipher.final(),
  ]);

  const result = plaintext.toString('utf8');

  // Zero the buffer after extracting the string
  plaintext.fill(0);

  return result;
}
