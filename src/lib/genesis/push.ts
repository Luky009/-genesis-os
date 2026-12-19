import { supabase } from '@/integrations/supabase/client';
import { getVapidPublicKey, savePushSubscription } from './push.functions';

export type PushState =
  | 'unsupported'
  | 'denied'
  | 'off'
  | 'on';

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  return existing ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function currentPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function keyToBase64Url(key: ArrayBuffer | null): string {
  if (!key) throw new Error('Prohlížeč nevrátil klíče odběru.');
  let binary = '';
  for (const byte of new Uint8Array(key)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Ask permission, subscribe, and store the subscription for this user. */
export async function enablePush(userId: string): Promise<void> {
  if (!pushSupported()) throw new Error('Tento prohlížeč push oznámení nepodporuje.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Oznámení nebyla povolena v prohlížeči.');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const { publicKey } = await getVapidPublicKey();
  const serverKey = urlBase64ToUint8Array(publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    // A subscription created under a different VAPID key can never receive
    // our pushes (push service rejects them); replace it instead of reusing.
    const existingKey = sub.options.applicationServerKey
      ? new Uint8Array(sub.options.applicationServerKey)
      : null;
    const matches =
      existingKey !== null &&
      existingKey.length === serverKey.length &&
      existingKey.every((byte, i) => byte === serverKey[i]);
    if (!matches) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: serverKey as BufferSource,
  });
  // Always (re)store server-side: browser subscription alone is not enough,
  // the server needs the row to deliver partner notifications.
  await savePushSubscription({
    data: {
      endpoint: sub.endpoint,
      p256dh: keyToBase64Url(sub.getKey('p256dh')),
      auth: keyToBase64Url(sub.getKey('auth')),
      userAgent: navigator.userAgent.slice(0, 300),
    },
  });
  void userId;
}

/** Unsubscribe this device and remove its stored subscription. */
export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
}
