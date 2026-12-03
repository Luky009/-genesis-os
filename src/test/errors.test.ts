import { describe, it, expect } from 'vitest';
import { friendlyError } from '@/lib/genesis/errors';
const pg=(message:string,code='P0001')=>({message,code,details:null,hint:null});
describe('friendlyError',()=>{
 it('maps a PostgrestError (not an Error instance) for missing profile',()=>expect(friendlyError(pg('Chybí vlastní profil')).kind).toBe('profile'));
 it('maps missing consent',()=>expect(friendlyError(pg('Nejdříve potvrďte souhlas')).kind).toBe('consent'));
 it('maps existing membership',()=>expect(friendlyError(pg('Již jste členem prostoru')).kind).toBe('member'));
 it('maps network failure',()=>expect(friendlyError(new TypeError('Failed to fetch')).kind).toBe('network'));
 it('hides unknown technical details',()=>expect(friendlyError(pg('relation x does not exist','42P01')).message).not.toContain('relation'));
});