// Transcripts are in UTC. Days and hours only make sense in the user's own time zone.

export interface LocalTime {
  day: string;
  hour: number;
}

export function localClock(timeZone: string): (instant: string | number) => LocalTime {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
  });
  return (instant) => {
    const part: Record<string, string> = {};
    for (const { type, value } of format.formatToParts(new Date(instant))) part[type] = value;
    return { day: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) };
  };
}

export function longestStreak(days: Iterable<string>): number {
  let best = 0;
  let run = 0;
  let previous = Number.NaN;
  for (const day of [...new Set(days)].sort()) {
    const n = Date.parse(`${day}T00:00:00Z`) / 86_400_000;
    run = n === previous + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = n;
  }
  return best;
}
