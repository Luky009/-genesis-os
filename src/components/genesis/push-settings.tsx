import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Bell, BellOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { currentPushState, disablePush, enablePush, type PushState } from '@/lib/genesis/push';
import { sendTestPush } from '@/lib/genesis/push.functions';
import { useGenesis } from './provider';

const stateText: Record<PushState, string> = {
  unsupported: 'Tento prohlížeč push oznámení nepodporuje. Na iPhonu nejdřív přidejte aplikaci na plochu.',
  denied: 'Oznámení jsou v prohlížeči zakázaná. Povolte je v nastavení prohlížeče pro tento web.',
  off: 'Vypnuto na tomto zařízení.',
  on: 'Zapnuto na tomto zařízení. Oznámení neobsahuje text zprávy, jen jméno odesílatele.',
};

export function PushSettings() {
  const g = useGenesis();
  const test = useServerFn(sendTestPush);
  const [state, setState] = useState<PushState>('off');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void currentPushState().then(setState);
  }, []);

  async function toggle(value: boolean) {
    if (!g.user || busy) return;
    setBusy(true);
    try {
      if (value) {
        await enablePush(g.user.id);
        toast.success('Oznámení zapnuta na tomto zařízení.');
      } else {
        await disablePush();
        toast.success('Oznámení vypnuta na tomto zařízení.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Oznámení se nepodařilo nastavit.');
    } finally {
      setState(await currentPushState());
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    try {
      const { sent, total } = await test();
      if (sent > 0) toast.success('Zkušební oznámení odesláno.');
      else if (total === 0)
        toast.error('Server nemá uložený odběr tohoto zařízení. Vypněte a znovu zapněte oznámení.');
      else toast.error('Push služba oznámení odmítla. Vypněte a znovu zapněte oznámení.');
    } catch {
      toast.error('Zkušební oznámení se nepodařilo odeslat.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content-section">
      <h2>
        {state === 'on' ? <Bell /> : <BellOff />}Oznámení
      </h2>
      <label className="setting-row">
        <div>
          <strong>Push oznámení o nových zprávách</strong>
          <p>{stateText[state]}</p>
          <p>Každý si zapíná oznámení sám na svém zařízení. Kliknutí otevře chat.</p>
        </div>
        <Switch
          disabled={busy || state === 'unsupported' || state === 'denied'}
          checked={state === 'on'}
          onCheckedChange={(v) => void toggle(v)}
        />
      </label>
      {state === 'on' && (
        <Button variant="outline" disabled={busy} onClick={() => void sendTest()}>
          Odeslat zkušební oznámení
        </Button>
      )}
    </section>
  );
}
