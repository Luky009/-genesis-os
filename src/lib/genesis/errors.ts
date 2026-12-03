export type ErrorKind='profile'|'consent'|'member'|'auth'|'network'|'known'|'unknown';
const KNOWN:[RegExp,ErrorKind,string][]=[
 [/Chybí vlastní profil/i,'profile','Nejdříve doplňte své jméno v profilu.'],
 [/souhlas/i,'consent','Nejdříve potvrďte vlastní souhlas v úvodním nastavení.'],
 [/Již jste členem|již obsazen|dva členy/i,'member','Už jste členem společného prostoru. Obnovte stránku.'],
 [/Přihlaste se|JWT|not authenticated/i,'auth','Přihlášení vypršelo. Přihlaste se znovu.'],
 [/Failed to fetch|NetworkError|fetch failed|timeout/i,'network','Spojení selhalo. Zkontrolujte připojení a zkuste to znovu.'],
];
function text(e:unknown){if(e instanceof Error)return e.message;if(e&&typeof e==='object'&&'message' in e&&typeof (e as {message:unknown}).message==='string')return (e as {message:string}).message;return '';}
/** Only a short code (no message, no user data) is safe to log. */
export function errorCode(e:unknown){return e&&typeof e==='object'&&'code' in e?String((e as {code:unknown}).code).slice(0,10):'';}
export function friendlyError(e:unknown):{kind:ErrorKind;message:string}{
 const m=text(e);
 for(const [re,kind,message] of KNOWN) if(re.test(m)) return {kind,message};
 // Our own Czech RAISE messages from database functions are already user-facing.
 if(errorCode(e)==='P0001'&&m.length>0&&m.length<160) return {kind:'known',message:m};
 return {kind:'unknown',message:'Změnu se nepodařilo uložit. Zkuste to prosím znovu.'};
}