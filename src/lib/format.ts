/** Numbers the way a person reads them: a duration, a token count. */

/** 75 -> "1 min 15 s", 3725 -> "1 h 2 min", 9.4 -> "9 s" */
export function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "-"
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`
}

/** 1409394 -> "1,409,394" */
export const count = (n: number | null | undefined) => (n === null || n === undefined ? "-" : Math.round(n).toLocaleString("en-US"))
