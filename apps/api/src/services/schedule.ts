const WEEKDAY = new Map([["Sun", 0], ["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6]]);
const minute = (value: string) => { const [h, m] = value.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { weekday: WEEKDAY.get(value.weekday ?? "") ?? -1, date: `${value.year}-${value.month}-${value.day}`, time: `${value.hour}:${value.minute}` };
}

/** Convert a local workshop wall-clock time to UTC without assuming the server timezone. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minuteValue] = time.split(":").map(Number);
  if (!year || !month || !day || hour === undefined || minuteValue === undefined || hour > 23 || minuteValue > 59) return null;
  const target = Date.UTC(year, month - 1, day, hour, minuteValue);
  if (new Date(target).toISOString().slice(0, 10) !== date) return null;
  let candidate = target;
  for (let i = 0; i < 4; i += 1) {
    const formatted = localParts(new Date(candidate), timeZone);
    const actual = Date.UTC(Number(formatted.date.slice(0, 4)), Number(formatted.date.slice(5, 7)) - 1, Number(formatted.date.slice(8, 10)), Number(formatted.time.slice(0, 2)), Number(formatted.time.slice(3, 5)));
    candidate += target - actual;
  }
  const result = new Date(candidate);
  const local = localParts(result, timeZone);
  return local.date === date && local.time === time ? result : null; // rejects nonexistent DST wall times
}

export function timeMinutes(value: string) { return minute(value); }

export function hasConcurrentCapacity(start: Date, end: Date, intervals: { startsAt: Date; endsAt: Date }[], capacity: number) {
  const points = [{ at: start.getTime(), delta: 1 }, { at: end.getTime(), delta: -1 }, ...intervals.flatMap((item) => [{ at: Math.max(start.getTime(), item.startsAt.getTime()), delta: 1 }, { at: Math.min(end.getTime(), item.endsAt.getTime()), delta: -1 }])].sort((a, b) => a.at - b.at || a.delta - b.delta);
  let active = 0;
  for (const point of points) { active += point.delta; if (active > capacity) return false; }
  return true;
}
