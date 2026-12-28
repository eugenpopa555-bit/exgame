import { z } from 'zod';
export const CALENDAR_KINDS = ['reminder','birthday','appointment','meeting','bill','event'] as const;
export const CALENDAR_REPEAT = ['none','daily','weekly','monthly','yearly'] as const;
export const CALENDAR_LEADS = [0,5,15,30,60,1440,10080] as const;
export const calendarDraft = z.object({ id: z.string().uuid().optional(), revision: z.number().int().positive().optional(), title: z.string().trim().min(1).max(160), notes: z.string().max(2000).default(''), kind: z.enum(CALENDAR_KINDS).default('reminder'), starts_local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/), timezone: z.string().max(80), repeat: z.enum(CALENDAR_REPEAT).default('none'), lead_minutes: z.number().int().refine(v => (CALENDAR_LEADS as readonly number[]).includes(v)).default(0), sound: z.boolean().default(true), vibration: z.boolean().default(true) });
export type CalendarDraft = z.infer<typeof calendarDraft>;
export type CalendarEvent = CalendarDraft & { id: string; revision: number; next_at: string | null };
export type CalendarOccurrence = { id: string; starts_at: string; popup_at: string; event: CalendarEvent };
export const CALENDAR_MARK = '📅 EXAI_EVENT:';
export function calendarId(body: string) { return /📅 EXAI_EVENT:([0-9a-f-]{36})/.exec(body)?.[1] ?? null; }
export function calendarShown(body: string) { return body.replace(/📅 EXAI_EVENT:[0-9a-f-]{36}/g,'').trim(); }
export function reminderRequest(text: string) { return /(?:aminte[șs]te[- ]mi|memento|ține minte|tine minte|reaminte[șs]te|напомни|напоминание|запомни.*(?:день|время|завтра)|remind me|set (?:a |an )?reminder)/iu.test(text); }
export function validTimezone(zone: string) { try { new Intl.DateTimeFormat('en',{timeZone:zone}).format(0); return true; } catch { return false; } }
export function localStamp(at: number, zone: string) {
  const p = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' }).formatToParts(at);
  const v = (t: string) => p.find(x=>x.type===t)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour')}:${v('minute')}:${v('second')}`;
}
/** Reject invalid dates, nonexistent and ambiguous DST wall times rather than silently changing them. */
export function localInstant(local: string, zone: string): string {
  if (!validTimezone(zone)) throw new Error('timezone');
  const target = local.length === 16 ? `${local}:00` : local;
  const naive = Date.parse(`${target}Z`);
  if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0,19) !== target) throw new Error('date');
  const candidates = new Set<number>();
  for (const shift of [-86400000,0,86400000]) {
    const sample = naive + shift;
    const offset = Date.parse(`${localStamp(sample,zone)}Z`) - sample;
    const at = naive-offset;
    if (localStamp(at,zone)===target) candidates.add(at);
  }
  if (candidates.size!==1) throw new Error('ambiguous');
  return new Date([...candidates][0]!).toISOString();
}
/** Month-grid occurrence projection; monthly/yearly dates clamp to the original day, never drift. */
export function calendarOnDate(e: Pick<CalendarDraft,'starts_local'|'repeat'>, date: string) {
 const start=e.starts_local.slice(0,10);if(date<start)return false;
 if(e.repeat==='none')return date===start;
 const a=new Date(`${start}T00:00:00Z`),b=new Date(`${date}T00:00:00Z`);
 const days=Math.round((b.getTime()-a.getTime())/86400000);
 if(e.repeat==='daily')return true;if(e.repeat==='weekly')return days%7===0;
 if(e.repeat==='yearly'&&a.getUTCMonth()!==b.getUTCMonth())return false;
 return b.getUTCDate()===Math.min(a.getUTCDate(),new Date(Date.UTC(b.getUTCFullYear(),b.getUTCMonth()+1,0)).getUTCDate());
}
