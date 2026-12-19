import { createCipheriv, createECDH, createSign, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Minimal Web Push sender (RFC 8030 + RFC 8291 aes128gcm + RFC 8292 VAPID)
 * built on Node crypto only — no extra dependency.
 * The VAPID key pair is generated server-side on first use and stored in
 * public.push_config, readable only by the service role. The private key
 * never reaches a browser, the repo, or logs.
 */

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushPayload = { title: string; body: string; url: string };

const b64url = (buf: Buffer) => buf.toString('base64url');
const fromB64url = (s: string) => Buffer.from(s, 'base64url');

export function padPrivateKey(key: Buffer): Buffer {
  // ECDH may return fewer than 32 bytes when the scalar has leading zeros;
  // JWK 'd' and VAPID signing require the full 32-byte value.
  return key.length >= 32 ? key.subarray(key.length - 32) : Buffer.concat([Buffer.alloc(32 - key.length), key]);
}

export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(padPrivateKey(ecdh.getPrivateKey())) };
}

function vapidJwt(endpoint: string, subject: string, publicKey: string, privateKey: string): string {
  const aud = new URL(endpoint).origin;
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(
    Buffer.from(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })),
  );
  const signingInput = `${header}.${claims}`;
  // Build a JWK from the raw keys so Node can sign ES256 (raw r||s via ieee-p1363).
  const pub = fromB64url(publicKey);
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: b64url(pub.subarray(1, 33)),
    y: b64url(pub.subarray(33, 65)),
    d: b64url(padPrivateKey(fromB64url(privateKey))),
  };
  const signature = createSign('SHA256')
    .update(signingInput)
    .sign({ key: jwk as never, dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${b64url(signature)}`;
}

/** RFC 8291 aes128gcm content encryption for one subscription. */
export function encryptPayload(
  payload: Buffer,
  p256dh: string,
  authSecret: string,
): { body: Buffer; salt: Buffer; serverPublicKey: Buffer } {
  const uaPublic = fromB64url(p256dh);
  const auth = fromB64url(authSecret);
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const serverPublicKey = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, serverPublicKey]);
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, auth, keyInfo, 32));

  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

  // Single record: plaintext || 0x02 padding delimiter, GCM tag appended.
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final()]);
  const tag = cipher.getAuthTag();

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  const header = Buffer.concat([salt, rs, Buffer.from([serverPublicKey.length]), serverPublicKey]);
  return { body: Buffer.concat([header, ciphertext, tag]), salt, serverPublicKey };
}

export async function sendPush(
  sub: PushSubscriptionRow,
  payload: PushPayload,
  vapid: { publicKey: string; privateKey: string },
  subject = 'https://genesis-os-mocha.vercel.app',
): Promise<{ ok: boolean; status: number; gone: boolean }> {
  const { body } = encryptPayload(Buffer.from(JSON.stringify(payload)), sub.p256dh, sub.auth);
  const jwt = vapidJwt(sub.endpoint, subject, vapid.publicKey, vapid.privateKey);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'normal',
    },
    body: new Uint8Array(body),
  });
  return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
}

