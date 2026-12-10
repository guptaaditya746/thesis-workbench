/**
 * The state of the "New papers" form and its two conversions: to the request the backend checks
 * (services/paper-factory/src/paperfactory/grow/request.py) and back from a saved request.
 */
import type { PaperRequest, QuestionType, RequestQuestion } from "@/api/requests"

export interface QuestionForm {
  key: number
  type: QuestionType
  question: string
  system: string
  vs: string
  on: string
  measure: string
  setting: string
  above: string
  /** lookup, difference: a number; best: a system; trend: rising | falling | peak */
  answer: string
  /** list: the systems at or above the bound */
  answers: string[]
}

export interface FormState {
  id: string
  method: string
  followup: string
  benchmarks: string[]
  baselines: string[]
  measures: string[]
  depth: number
  year: string
  notes: string
  questions: QuestionForm[]
}

export const TYPES: { type: QuestionType; label: string; hint: string }[] = [
  { type: "lookup", label: "Lookup", hint: "One score of one system. The answer is a number between 0.05 and 0.97." },
  { type: "difference", label: "Difference", hint: "System minus the other system, default runs. The answer is a number, e.g. 0.074." },
  { type: "best", label: "Best", hint: "The system with the highest score. The answer is a system." },
  { type: "trend", label: "Trend", hint: "How a large system's score moves as more candidates are re-ranked, on the first benchmark." },
  { type: "list", label: "List", hint: "Every system at or above a bound. The answer is the list of systems." },
]
export const FALLBACK = { measures: ["MAP", "MRR@10", "P@10", "Recall@100", "nDCG@10", "nDCG@20"], shapes: ["falling", "peak", "rising"], depths: [50, 100, 200] }

let nextKey = 1
export const emptyQuestion = (type: QuestionType = "lookup"): QuestionForm =>
  ({ key: nextKey++, type, question: "", system: "", vs: "", on: "", measure: "", setting: "default", above: "", answer: "", answers: [] })

export const emptyForm = (): FormState => ({
  id: "", method: "", followup: "", benchmarks: ["", "", ""], baselines: ["", "", ""], measures: ["nDCG@10", "MRR@10"],
  depth: 100, year: "", notes: "", questions: [emptyQuestion()],
})

/** Every system the three papers report (request.systems): two lexical baselines, the three baselines, two sizes of each method. */
export function systemsOf(f: Pick<FormState, "method" | "followup" | "baselines">): string[] {
  const own = [f.method, f.followup].filter((x) => x.trim()).flatMap((x) => [`${x.trim()}-base`, `${x.trim()}-large`])
  return ["BM25", "BM25+RM3", ...f.baselines.map((b) => b.trim()).filter(Boolean), ...own]
}
export const largeOf = (f: Pick<FormState, "method" | "followup">) => [f.method, f.followup].filter((x) => x.trim()).map((x) => `${x.trim()}-large`)

function questionOf(q: QuestionForm, benchmarks: string[]): RequestQuestion {
  const base = { type: q.type, question: q.question.trim(), on: q.type === "trend" ? benchmarks[0] : q.on, measure: q.measure }
  switch (q.type) {
    case "lookup": return { ...base, system: q.system, setting: q.setting || "default", answer: q.answer.trim() }
    case "difference": return { ...base, system: q.system, vs: q.vs, answer: q.answer.trim() }
    case "best": return { ...base, answer: q.answer }
    case "trend": return { ...base, system: q.system, answer: q.answer }
    case "list": return { ...base, ...(q.above.trim() && Number.isFinite(Number(q.above)) ? { above: Number(q.above) } : {}), answer: q.answers }
  }
}

export function toRequest(f: FormState): PaperRequest {
  const benchmarks = f.benchmarks.map((x) => x.trim())
  const year = Number(f.year)
  return {
    id: f.id.trim(), method: f.method.trim(), followup: f.followup.trim(), benchmarks, baselines: f.baselines.map((x) => x.trim()),
    measures: f.measures, depth: f.depth, ...(f.year.trim() && Number.isInteger(year) ? { year } : {}),
    ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
    questions: f.questions.map((q) => questionOf(q, benchmarks)),
  }
}

const three = (xs: string[] | undefined) => [0, 1, 2].map((i) => xs?.[i] ?? "")

export function fromRequest(r: PaperRequest): FormState {
  return {
    id: r.id ?? "", method: r.method ?? "", followup: r.followup ?? "", benchmarks: three(r.benchmarks), baselines: three(r.baselines),
    measures: [r.measures?.[0] ?? "nDCG@10", r.measures?.[1] ?? "MRR@10"], depth: r.depth ?? 100, year: r.year ? String(r.year) : "",
    notes: r.notes ?? "",
    questions: (r.questions ?? []).map((q) => ({
      ...emptyQuestion(q.type), question: q.question ?? "", system: q.system ?? "", vs: q.vs ?? "", on: q.on ?? "", measure: q.measure ?? "",
      setting: q.setting ?? "default", above: q.above === undefined ? "" : String(q.above),
      answer: Array.isArray(q.answer) ? "" : String(q.answer ?? ""), answers: Array.isArray(q.answer) ? q.answer : [],
    })),
  }
}

/** Problems the browser can see at once; the real check is the backend's. */
export function idProblem(id: string): string | null {
  if (!id.trim()) return "Give the request a short id."
  return /^[a-z0-9][a-z0-9-]{0,39}$/.test(id.trim()) ? null : "Use lowercase letters, digits and dashes only (it becomes the file name)."
}
