import { describe,expect,it } from 'vitest';
import { calendarDraft,calendarId,calendarShown,calendarOnDate,localInstant,reminderRequest } from '@/lib/exai-calendar';
describe('Personal calendar rules',()=>{
 it('understands only explicit reminder requests in RO RU EN',()=>{for(const text of ['Amintește-mi mâine la ora 8 să merg la muncă.','Ține minte că pe 15 ianuarie este ziua de naștere a lui Andrei.','Amintește-mi peste două ore să sun pe cineva.','Напомни завтра в 8','Remind me in two hours'])expect(reminderRequest(text)).toBe(true);expect(reminderRequest('Explain a calendar app')).toBe(false);});
 it('preserves winter local time in Moldova',()=>expect(localInstant('2027-01-15T08:00','Europe/Chisinau')).toBe('2027-01-15T06:00:00.000Z'));
 it('preserves summer local time in Moldova',()=>expect(localInstant('2027-07-15T08:00','Europe/Chisinau')).toBe('2027-07-15T05:00:00.000Z'));
 it('rejects an unknown timezone',()=>expect(()=>localInstant('2027-01-15T08:00','Mars/Olympus')).toThrow());
 it('rejects a nonexistent DST time rather than shifting it',()=>expect(()=>localInstant('2027-03-28T02:30','Europe/Berlin')).toThrow());
 it('requires clarification for ambiguous autumn time',()=>expect(()=>localInstant('2027-10-31T02:30','Europe/Berlin')).toThrow());
 it('rejects impossible dates',()=>expect(()=>localInstant('2027-02-30T08:00','UTC')).toThrow());
 it('monthly recurrence clamps February but returns to January original day in March',()=>{const e={starts_local:'2027-01-31T08:00',repeat:'monthly' as const};expect(calendarOnDate(e,'2027-02-28')).toBe(true);expect(calendarOnDate(e,'2027-03-31')).toBe(true);expect(calendarOnDate(e,'2027-03-28')).toBe(false);});
 it('weekly recurrence uses the same weekday and cannot start before the first event',()=>{const e={starts_local:'2027-01-15T08:00',repeat:'weekly' as const};expect(calendarOnDate(e,'2027-01-22')).toBe(true);expect(calendarOnDate(e,'2027-01-21')).toBe(false);expect(calendarOnDate(e,'2027-01-08')).toBe(false);});
 it('birthday yearly recurrence clamps leap day and does not shift month',()=>{const e={starts_local:'2028-02-29T08:00',repeat:'yearly' as const};expect(calendarOnDate(e,'2029-02-28')).toBe(true);expect(calendarOnDate(e,'2029-03-01')).toBe(false);});
 it('accepts exactly the requested notification lead choices',()=>{for(const lead_minutes of [0,5,15,30,60,1440,10080])expect(calendarDraft.safeParse({title:'Andrei',starts_local:'2027-01-15T08:00',timezone:'UTC',lead_minutes}).success).toBe(true);expect(calendarDraft.safeParse({title:'Andrei',starts_local:'2027-01-15T08:00',timezone:'UTC',lead_minutes:42}).success).toBe(false);});
 it('resolves a saved event marker without displaying internal IDs as prose',()=>{const id='6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';const body=`Saved.\n📅 EXAI_EVENT:${id}`;expect(calendarId(body)).toBe(id);expect(calendarShown(body)).toBe('Saved.');});
});
