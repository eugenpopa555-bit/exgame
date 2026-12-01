export type GreetingPeriod = 'morning' | 'day' | 'evening';
export function greetingSlot(at: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Chisinau', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const part = (key: string) => parts.find(p => p.type === key)?.value ?? '';
  const hour = Number(part('hour'));
  const kind: GreetingPeriod | undefined = hour === 9 ? 'morning' : hour === 14 ? 'day' : hour === 21 ? 'evening' : undefined;
  return kind ? { date: `${part('year')}-${part('month')}-${part('day')}`, kind } : undefined;
}

export function greetingPrompt(date: string, kind: GreetingPeriod) {
  const scene = {
    morning: 'A beautiful fresh sunrise, breakfast or morning flowers, bright hopeful morning atmosphere.',
    day: 'A beautiful sunny afternoon, a peaceful garden, refreshing lunch or countryside walk, lively daylight atmosphere.',
    evening: 'A beautiful calm evening, sunset landscape, cozy tea or softly lit home, restful evening atmosphere.',
  }[kind];
  return `Create one original uplifting greeting photograph for the EX GAMING community for ${date}, ${kind}. ${scene} Choose a fresh composition distinct from earlier days. Seasonal details appropriate to this date, realistic beautiful photography, no people, no game characters, no logos, no text or watermarks. Square full-frame image. This is a friendly greeting, not an advertisement.`;
}

export function greetingPhotoPath(date: string, kind: GreetingPeriod) {
  return `telegram-greetings/${date}/${kind}.jpg`;
}