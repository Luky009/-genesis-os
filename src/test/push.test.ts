import { describe, expect, it } from 'vitest';
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { encryptPayload, generateVapidKeys, padPrivateKey } from '@/lib/genesis/push.server';

/** Receiver-side RFC 8291 decryption, mirroring what the browser does. */
function decrypt(body: Buffer, uaPrivate: Buffer, uaPublic: Buffer, auth: Buffer): Buffer {
  const salt = body.subarray(0, 16);
  const idlen = body[20]!;
  const serverPublic = body.subarray(21, 21 + idlen);
  const ciphertext = body.subarray(21 + idlen);
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(uaPrivate);
  const shared = ecdh.computeSecret(serverPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, serverPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, keyInfo, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const plain = Buffer.concat([
    decipher.update(ciphertext.subarray(0, ciphertext.length - 16)),
    decipher.final(),
  ]);
  expect(plain[plain.length - 1]).toBe(2); // padding delimiter
  return plain.subarray(0, plain.length - 1);
}

describe('web push crypto', () => {
  it('generates a P-256 VAPID pair with 65-byte public key', () => {
    const keys = generateVapidKeys();
    expect(Buffer.from(keys.publicKey, 'base64url')).toHaveLength(65);
    expect(Buffer.from(keys.privateKey, 'base64url')).toHaveLength(32);
  });

  it('pads short ECDH private keys to 32 bytes for VAPID JWK signing', () => {
    expect(padPrivateKey(Buffer.from([1, 2, 3]))).toHaveLength(32);
    expect(padPrivateKey(Buffer.from([1, 2, 3]))[31]).toBe(3);
    for (let i = 0; i < 50; i++) {
      expect(Buffer.from(generateVapidKeys().privateKey, 'base64url')).toHaveLength(32);
    }
  });

  it('encrypts payload decryptable by the subscription keys (RFC 8291)', () => {
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = randomBytes(16);
    const payload = Buffer.from(JSON.stringify({ title: 'Genesis OS', body: 'Nová zpráva od Báry', url: '/chat' }));
    const { body } = encryptPayload(payload, ua.getPublicKey().toString('base64url'), auth.toString('base64url'));
    const plain = decrypt(body, ua.getPrivateKey(), ua.getPublicKey(), auth);
    expect(JSON.parse(plain.toString())).toEqual({
      title: 'Genesis OS',
      body: 'Nová zpráva od Báry',
      url: '/chat',
    });
  });

  it('service worker shows notification and opens chat on click', () => {
    const sw = readFileSync('public/sw.js', 'utf8');
    expect(sw).toContain('showNotification');
    expect(sw).toContain('notificationclick');
    expect(sw).toContain('/chat');
  });

  it('migration 0014 keeps subscriptions owner-scoped and config service-only', () => {
    const sql = readFileSync('drizzle/migrations/0014_push_notifications.sql', 'utf8');
    expect(sql).toContain('FORCE ROW LEVEL SECURITY');
    expect(sql).toContain('user_id = (SELECT auth.uid())');
    expect(sql).toContain('REVOKE ALL ON public.push_config FROM PUBLIC, anon, authenticated');
    expect(sql).not.toMatch(/CREATE POLICY[^;]*push_config/);
  });
});
