/**
 * The backend counts characters the way Python does (code points); a JavaScript string counts UTF-16 units, so a
 * character outside the basic plane (an emoji, some math letters) is 2 here and 1 there. `jsOffset(text)` gives
 * the function that turns a Python offset into the JavaScript one.
 */
export function jsOffset(text: string): (at: number) => number {
  if (!/[\ud800-\udfff]/.test(text)) return (at) => Math.max(0, Math.min(text.length, at))
  const starts: number[] = []
  let i = 0
  for (const ch of text) {
    starts.push(i)
    i += ch.length
  }
  starts.push(i)
  return (at) => starts[Math.max(0, Math.min(starts.length - 1, at))]
}
