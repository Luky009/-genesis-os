import { z } from 'zod';
export const entrySchema = z.object({ title: z.string().trim().max(200), body: z.string().trim().min(1,'Doplňte text.').max(10000,'Text může mít nejvýše 10 000 znaků.'), shared: z.boolean() });
export const profileSchema = z.object({ display_name: z.string().trim().min(2,'Jméno musí mít alespoň dva znaky.').max(60), bio: z.string().max(2000) });
export const sections = [
 { name:'Hodnoty', questions:['Co je pro mě ve vztahu nejdůležitější?','Jak pro mě vypadá důvěra?','Co pro mě znamená věrnost?','Které tři hodnoty mě vedou?','V čem nechci dělat kompromisy?'] },
 { name:'Komunikace', questions:['Jak chci otevírat citlivá témata?','Co mi pomáhá cítit se vyslyšeně?','Jak poznám, že potřebuji pauzu?','Jaký způsob komunikace mi nevyhovuje?','Jak vyjadřuji nesouhlas s respektem?'] },
 { name:'Potřeby', questions:['Kdy se cítím v bezpečí?','Kolik času o samotě potřebuji?','Co potřebuji po náročném dni?','Jakou podporu si přeji?','Jak poznám, že potřebuji blízkost?'] },
 { name:'Hranice', questions:['Jaké jsou mé osobní hranice?','Co nechci sdílet digitálně?','Jak chci říkat ne?','Co mi pomáhá přijmout odmítnutí?','Kdy se cítím pod tlakem?'] },
 { name:'Emoce', questions:['Jak popisuji svůj smutek?','Co mě uklidňuje?','Jak prožívám radost?','Co dělám, když mám strach?','Jak si všímám svého napětí?'] },
 { name:'Blízkost', questions:['Jak přijímám náklonnost?','Jak projevuji péči?','Jak vypadá příjemný společný večer?','Co mi pomáhá cítit spojení?','Jaké projevy blízkosti chci domlouvat předem?'] },
 { name:'Každodennost', questions:['Jak se chci dělit o domácí úkoly?','Jak vnímám peníze?','Co mi pomáhá odpočívat?','Jak plánujeme společný čas?','Co mi dává energii během týdne?'] },
 { name:'Vyjasnění', questions:['Co mi pomáhá při neshodě?','Jak poznám dobrou omluvu?','Jak chci napravovat nedorozumění?','Jak dlouhou pauzu si obvykle přeji?','Jak poznám, že jsme připraveni pokračovat?'] },
 { name:'Vzpomínky', questions:['Jaká vzpomínka mě formovala?','Kterou společnou chvíli si cením?','Co se mi kdysi osvědčilo?','Jakou zkušenost nechci opakovat?','Jak se může můj pohled lišit od partnerova?'] },
 { name:'Budoucnost', questions:['Na co se těším?','Co chci společně rozvíjet?','Co se chci naučit o sobě?','Jak vypadá naše udržitelná rutina?','Jaký malý krok si teď přeji?'] },
];
export function canShare(pair: string | null, consent: boolean) { return Boolean(pair && consent); }
export function redact(text: string) { return text.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[e-mail odstraněn]').replace(/(?:\+420\s*)?(?:\d[\s-]*){9,}/g,'[telefon odstraněn]'); }
export const demoReply = 'Ukázkový návrh, nikoli odpověď AI: „Když se to stalo, cítil/a jsem se… Potřebuji… Můžeme se domluvit na…?“ Nemám dostatek dat k závěru o motivech druhého člověka.';
export function head(title: string, description: string) { const brandedDescription = description.replaceAll('Genesis Together', 'Genesis Infinity'); return { meta:[{title:`${title} · Genesis Infinity`},{name:'description',content:brandedDescription},{property:'og:title',content:`${title} · Genesis Infinity`},{property:'og:description',content:brandedDescription},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}] }; }