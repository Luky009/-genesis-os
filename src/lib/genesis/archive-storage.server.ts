import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

/** Native Storage API only. Enumerate the caller's folder, including failed-upload leftovers. */
export async function removeArchiveFolder(client: SupabaseClient<Database>, folder: string) {
  const paths: string[] = [];
  async function list(prefix: string) {
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await client.storage.from('genesis-archives').list(prefix, { limit: 100, offset });
      if (error) throw new Error('Soukromé soubory nelze načíst. Výmaz nebyl dokončen.');
      const rows = data ?? [];
      for (const item of rows) {
        if (item.id) paths.push(`${prefix}/${item.name}`);
        else await list(`${prefix}/${item.name}`);
      }
      if (rows.length < 100) break;
    }
  }
  await list(folder);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await client.storage.from('genesis-archives').remove(paths.slice(i, i + 100));
    if (error) throw new Error('Soukromé soubory nelze odstranit. Výmaz bezpečně opakujte.');
  }
}