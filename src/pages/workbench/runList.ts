/**
 * How the Workbench names and orders runs (Run pane, Evaluation pane). Pure functions over GET /api/evqa/runs.
 * A benchmark run is named by its system in plain words, in the fixed system order of SYSTEMS.
 */
import type { QuestionScore, RunItem } from "@/api/evqaRuns"

/** The six systems of the benchmark, in a fixed order, each with one plain line on how it works. */
export const SYSTEMS: Record<string, string> = {
  ours: "works in steps: find the papers, pull out the numbers, then answer",
  "long-context": "gets every paper at once and answers in one go",
  "pqa-rag": "PaperQA2: searches for text pieces, then answers",
  "pqa-agent": "PaperQA2: plans its own search steps",
  "pqa-agent-fixed": "PaperQA2: the same tools in a fixed order",
  "closed-book": "sees no papers at all: the lowest any system should score",
}

export const SYSTEM_NAME: Record<string, string> = {
  ours: "Our system", "long-context": "Long context", "pqa-rag": "PaperQA2 search", "pqa-agent": "PaperQA2 agent",
  "pqa-agent-fixed": "PaperQA2 agent, fixed steps", "closed-book": "Closed book (no papers)",
}
const ORDER = Object.keys(SYSTEMS)

/** The name a person reads: the system for a benchmark run, "You asked" for an Ask run, else the config name. */
export function runTitle(r: RunItem): string {
  if (r.kind === "bench" && r.label) return SYSTEM_NAME[r.label] ?? r.label
  if (r.kind === "ask") return `You asked, ${new Date(r.mtime * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
  return r.name ?? r.run_id
}

export const percent = (v: number | null | undefined) => (v == null ? "" : `${Math.round(v * 100)}%`)

export type RunGroups = { bench: RunItem[]; ask: RunItem[]; other: RunItem[] }

/** The runs of one domain ("" = every domain): benchmark runs in system order, then the rest, newest first. */
export function groupRuns(list: RunItem[], domain: string): RunGroups {
  const mine = list.filter((r) => !domain || r.domain === domain)
  const newest = (a: RunItem, b: RunItem) => b.mtime - a.mtime
  const rank = (r: RunItem) => { const i = ORDER.indexOf(r.label ?? ""); return i < 0 ? ORDER.length : i }
  return {
    bench: mine.filter((r) => r.kind === "bench").sort((a, b) => rank(a) - rank(b) || newest(a, b)),
    ask: mine.filter((r) => r.kind === "ask").sort(newest),
    other: mine.filter((r) => r.kind !== "bench" && r.kind !== "ask").sort(newest),
  }
}

export const flat = (g: RunGroups) => [...g.bench, ...g.other, ...g.ask]

/** The run a pane opens first: the asked-for one if it exists, else the first run of the domain (a scored one
 * if `scored`), else any run. */
export function defaultRun(list: RunItem[], domain: string, wanted: string, scored = false): string {
  if (wanted && list.some((r) => r.run_id === wanted)) return wanted
  const mine = flat(groupRuns(list, domain))
  const pool = mine.length ? mine : flat(groupRuns(list, ""))
  return ((scored && pool.find((r) => r.has_eval)) || pool[0])?.run_id ?? ""
}

export type Mark = "right" | "partly" | "wrong" | "none"

/** One word for a question's score: the answer-text score when there is one, else the structured L3 score. */
export function markOf(q: QuestionScore | undefined): { mark: Mark; score: number | null } {
  if (!q) return { mark: "none", score: null }
  const score = q.l3_text?.score ?? q.l3?.score ?? null
  const exact = q.l3_text ? q.l3_text.exact : q.l3?.exact
  if (score === null) return { mark: "none", score }
  return { mark: exact || score >= 0.9995 ? "right" : score > 0 ? "partly" : "wrong", score }
}
export const MARK_WORD: Record<Mark, string> = { right: "right", partly: "partly right", wrong: "wrong", none: "no score" }
export const MARK_CLASS: Record<Mark, string> = {
  right: "border-emerald-600/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  partly: "border-amber-600/50 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  wrong: "border-red-600/50 bg-red-500/15 text-red-800 dark:text-red-300",
  none: "text-muted-foreground",
}
