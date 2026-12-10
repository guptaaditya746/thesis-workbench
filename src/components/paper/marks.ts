/**
 * Marks in a paper: where they go and how they become `<mark>` elements.
 *
 * A mark is a span [start, end) of the paper text (JavaScript string offsets) with a kind and an id. Marks are put
 * into the text BEFORE Markdown is parsed, as two invisible sentinels (private-use characters) at the start and at
 * the end. Sentinels are plain text to Markdown and to the HTML parser, so they survive inside a Markdown table
 * cell and inside a raw HTML table alike. After parsing (and after rehype-raw), `rehypeMarks` walks the tree and
 * wraps every piece of text between a start and an end sentinel in `<mark data-id data-kind data-n>`. A span that
 * crosses an element border (bold, a table cell, a paragraph) therefore becomes several `<mark>` pieces instead of
 * broken HTML, and two overlapping marks give one piece that carries both kinds.
 *
 * Only the two points where the sentinels go must be safe. `insertMarks` moves a start forward and an end backward
 * until each sits next to real content: never inside an HTML tag, a link target, a table rule or in front of a
 * heading, list or table-cell sign, where an extra character would change what Markdown sees.
 */
import type { Element, ElementContent, Properties, Root, RootContent, Text } from "hast"

export interface PaperMark {
  start: number
  end: number
  kind: string
  id: string
}

const OPEN = 0xe000
const CLOSE = 0xe001
const BASE = 0xe100
const RADIX = 4096
const TOKEN = /[][-]{2}/g
const STRAY = /[]/g

const token = (open: boolean, n: number) =>
  String.fromCharCode(open ? OPEN : CLOSE, BASE + Math.floor(n / RADIX), BASE + (n % RADIX))

/** A stretch of the text where a sentinel must not go. `grow`: step out by widening the mark, else by narrowing. */
type Zone = { a: number; b: number; grow: boolean }

const NARROW: RegExp[] = [
  /<!--[\s\S]*?-->|<\/?[A-Za-z][^<>]*>/g, // an HTML tag or comment
  /!\[[^\]\n]*\]\([^)\n]*\)/g, // an image
  /\]\([^)\n]*\)/g, // the target of a link
  /^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, // the rule under a table head, or ---
  /^[ \t]*(?:[-*_][ \t]*){3,}$/gm, // a thematic break
  /^[ \t]*={2,}[ \t]*$/gm, // the underline of a heading
  /^[ \t]*(?:`{3,}|~{3,}).*$/gm, // a code fence
  /^[ \t]*(?:(?:#{1,6}|[-+*]|\d{1,9}[.)])[ \t]+|>[ \t]?)+/gm, // heading, list and quote signs at a line start
]
const WIDEN: RegExp[] = [
  /\\[!-/:-@[-`{-~]/g, // a backslash escape
  /&(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g, // an entity such as &amp;
]

function findZones(text: string): Zone[] {
  const zones: Zone[] = []
  for (const [list, grow] of [[NARROW, false], [WIDEN, true]] as const) {
    for (const re of list) {
      for (const m of text.matchAll(re)) if (m[0].length > 0) zones.push({ a: m.index, b: m.index + m[0].length, grow })
    }
  }
  return zones
}

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)
const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c)

/** Is the character at `p` a Markdown sign a start sentinel must not stand in front of? */
function signAhead(text: string, p: number): boolean {
  const c = text[p]
  if (c === "*" || c === "|") return true
  if (c === "~") return text[p + 1] === "~" || text[p - 1] === "~"
  if (c === "_") return !isWord(text[p - 1])
  return false
}

/** Is the character before `p` a Markdown sign an end sentinel must not stand behind? */
function signBehind(text: string, p: number): boolean {
  const c = text[p - 1]
  if (text[p - 2] === "\\") return false
  if (c === "*" || c === "|") return true
  if (c === "~") return text[p - 2] === "~" || text[p] === "~"
  if (c === "_") return !isWord(text[p])
  return false
}

function settleStart(text: string, at: number, zones: Zone[]): number {
  let p = at
  for (let round = 0; round < 64; round++) {
    const before = p
    while (p < text.length && isSpace(text[p])) p++
    for (const z of zones) {
      if (z.grow ? z.a < p && p < z.b : z.a <= p && p < z.b) p = z.grow ? z.a : z.b
    }
    while (p < text.length && signAhead(text, p)) p++
    if (p === before) break
  }
  return p
}

function settleEnd(text: string, at: number, zones: Zone[]): number {
  let p = at
  for (let round = 0; round < 64; round++) {
    const before = p
    while (p > 0 && isSpace(text[p - 1])) p--
    for (const z of zones) {
      if (z.grow ? z.a < p && p < z.b : z.a < p && p <= z.b) p = z.grow ? z.b : z.a
    }
    while (p > 0 && signBehind(text, p)) p--
    if (p === before) break
  }
  return p
}

export interface Inserted {
  /** the paper text with the sentinels in it: give this to Markdown */
  markdown: string
  /** indexes (into the marks given) of marks that have no place in the text, e.g. a span inside a link target */
  dropped: number[]
}

/** Put a start and an end sentinel for every mark into the text. The mark's index in `marks` is its number. */
export function insertMarks(text: string, marks: readonly PaperMark[]): Inserted {
  const clean = text.replace(STRAY, "�")
  if (marks.length === 0) return { markdown: clean, dropped: [] }
  const zones = findZones(clean)
  const dropped: number[] = []
  const points: { at: number; open: boolean; n: number }[] = []
  marks.forEach((m, n) => {
    const lo = Math.max(0, Math.min(clean.length, Math.floor(m.start)))
    const hi = Math.max(0, Math.min(clean.length, Math.floor(m.end)))
    if (!(lo < hi)) return void dropped.push(n)
    const start = settleStart(clean, lo, zones)
    const end = settleEnd(clean, hi, zones)
    if (!(start < end)) return void dropped.push(n)
    points.push({ at: start, open: true, n }, { at: end, open: false, n })
  })
  // at one place: ends first, so that two marks that only touch do not overlap
  points.sort((x, y) => x.at - y.at || Number(x.open) - Number(y.open) || x.n - y.n)
  let out = ""
  let pos = 0
  for (const p of points) {
    out += clean.slice(pos, p.at) + token(p.open, p.n)
    pos = p.at
  }
  return { markdown: out + clean.slice(pos), dropped }
}

type Parent = Root | Element
const UNSAFE = new Set(["script", "style", "iframe", "object", "embed", "link", "meta", "base", "form"])
/** Elements that may hold only other table parts: a `<mark>` around the white space between them would be wrong HTML. */
const NO_TEXT = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup", "ul", "ol", "select"])

function eachText(node: Parent, visit: (value: string) => void) {
  for (const child of node.children) {
    if (child.type === "text") visit(child.value)
    else if (child.type === "element") eachText(child, visit)
  }
}

/**
 * rehype plugin (run it after rehype-raw): turns the sentinels of `insertMarks` into `<mark>` elements.
 * Each `<mark>` has `data-n` (the numbers of the marks that cover it, innermost first), `data-id` (the id of the
 * innermost one), `data-kind` (their kinds, sorted) and, on the first piece of a mark, `data-first` (its numbers).
 * It also drops elements and attributes a paper has no use for (script, style, on... handlers).
 */
export function rehypeMarks({ marks }: { marks: readonly PaperMark[] }) {
  return (tree: Root) => {
    // 1. which marks have both sentinels in the text, in the right order
    const firstOpen = new Map<number, number>()
    const lastClose = new Map<number, number>()
    let order = 0
    eachText(tree, (value) => {
      for (const m of value.matchAll(TOKEN)) {
        const n = (m[0].charCodeAt(1) - BASE) * RADIX + (m[0].charCodeAt(2) - BASE)
        if (m[0].charCodeAt(0) === OPEN) { if (!firstOpen.has(n)) firstOpen.set(n, order) } else lastClose.set(n, order)
        order++
      }
    })
    const valid = new Set<number>()
    for (const [n, at] of firstOpen) if (marks[n] && (lastClose.get(n) ?? -1) > at) valid.add(n)

    // 2. wrap the text between them
    const open: number[] = []
    const begun = new Set<number>()
    const size = (n: number) => marks[n].end - marks[n].start
    const wrap = (value: string): ElementContent => {
      const ns = [...open].sort((x, y) => size(x) - size(y) || x - y)
      const first = ns.filter((n) => !begun.has(n))
      first.forEach((n) => begun.add(n))
      const properties: Properties = {
        dataN: ns.join(" "),
        dataId: marks[ns[0]].id,
        dataKind: [...new Set(ns.map((n) => marks[n].kind))].sort().join(" "),
      }
      if (first.length > 0) properties.dataFirst = first.join(" ")
      return { type: "element", tagName: "mark", properties, children: [{ type: "text", value }] }
    }
    const splitText = (node: Text, parent: Parent): ElementContent[] => {
      const out: ElementContent[] = []
      const bare = parent.type === "element" && NO_TEXT.has(parent.tagName)
      const emit = (value: string) => {
        if (value === "") return
        if (open.length === 0 || bare || value.trim() === "") out.push({ type: "text", value })
        else out.push(wrap(value))
      }
      let pos = 0
      for (const m of node.value.matchAll(TOKEN)) {
        emit(node.value.slice(pos, m.index))
        pos = m.index + m[0].length
        const n = (m[0].charCodeAt(1) - BASE) * RADIX + (m[0].charCodeAt(2) - BASE)
        if (!valid.has(n)) continue
        const i = open.indexOf(n)
        if (m[0].charCodeAt(0) === OPEN) { if (i < 0) open.push(n) } else if (i >= 0) open.splice(i, 1)
      }
      emit(node.value.slice(pos))
      return out
    }
    const walk = (parent: Parent) => {
      const children: RootContent[] = []
      for (const child of parent.children) {
        if (child.type === "text") children.push(...splitText(child, parent))
        else if (child.type === "element") {
          if (UNSAFE.has(child.tagName)) continue
          for (const [key, value] of Object.entries(child.properties)) {
            if (/^on/i.test(key)) delete child.properties[key]
            else if (typeof value === "string" && TOKEN.test(value)) child.properties[key] = value.replace(TOKEN, "")
            TOKEN.lastIndex = 0
          }
          walk(child)
          children.push(child)
        } else children.push(child)
      }
      parent.children = children as typeof parent.children
    }
    walk(tree)
  }
}

/** How many of the marks are drawn in `root`: the distinct mark numbers on its `<mark>` elements. */
export function renderedMarks(root: ParentNode): Set<number> {
  const seen = new Set<number>()
  for (const el of root.querySelectorAll("mark[data-n]")) {
    for (const n of (el.getAttribute("data-n") ?? "").split(" ")) if (n !== "") seen.add(Number(n))
  }
  return seen
}
