/** Attach the browser's offset so a datetime-local value is stored as that instant, not as UTC wall time. */
export function withLocalOffset(value: string | null): string | null {
  if (!value) return null;
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(value)) return value;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  const local = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), 0);
  const offset = -local.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
