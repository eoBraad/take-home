import { describe, it, expect } from 'vitest';
import { encrypt, decrypt, type EncryptedData } from '../services/crypto.service.js';

describe('crypto.service', () => {
  it('encrypts and decrypts a password correctly', () => {
    const password = 'minha-senha-super-secreta';
    const encrypted = encrypt(password);
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(password);
  });

  it('produces different ciphertexts for the same input (unique IV)', () => {
    const password = 'same-password';
    const a = encrypt(password);
    const b = encrypt(password);
    expect(a.ciphertext).not.toEqual(b.ciphertext);
    expect(a.iv).not.toEqual(b.iv);
  });

  it('returns correct buffer sizes', () => {
    const encrypted = encrypt('test');
    expect(encrypted.iv.length).toBe(12);       // GCM standard IV
    expect(encrypted.authTag.length).toBe(16);   // 128-bit auth tag
  });

  it('throws on tampered ciphertext', () => {
    const encrypted = encrypt('original');
    const tampered: EncryptedData = {
      ...encrypted,
      ciphertext: Buffer.from('tampered-data'),
    };
    expect(() => decrypt(tampered)).toThrow();
  });

  it('throws on wrong auth tag', () => {
    const encrypted = encrypt('original');
    const tampered: EncryptedData = {
      ...encrypted,
      authTag: Buffer.alloc(16, 0),
    };
    expect(() => decrypt(tampered)).toThrow();
  });

  it('handles empty string', () => {
    const encrypted = encrypt('');
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe('');
  });

  it('handles unicode characters', () => {
    const password = 'Sêñhá-cóm-àçéntós-🔐';
    const encrypted = encrypt(password);
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(password);
  });
});
