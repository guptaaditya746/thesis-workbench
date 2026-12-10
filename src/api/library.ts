/** /api/library (backend/webapp/library_api.py): corpora, papers with their facts, question sets with gold, scores. */
import { getJson } from "./client"

export interface Corpus { id: string; papers: number; has_facts: boolean; question_sets: string[] }

/** A number the paper generator planted. `spans` are Python offsets into paper.md (see lib/offsets.ts). */
export interface Fact {
  id: string
  kind: string
  about: string
  measure: string
  on: string
  setting: Record<string, unknown>
  value: string
  shown: string
  table: string
  spans: [number, number][]
}

export interface PaperRow { id: string; title: string; type: string; year: number | null; venue: string; facts: number }
export interface Paper extends Omit<PaperRow, "facts"> { authors: string[]; text: string; facts: Fact[] }

export interface QuestionSet { set: string; questions: number; types: Record<string, number> }
/** role: part of the answer | another place that gives the same answer | compared by the key | close but not asked */
export interface GoldFact extends Fact { paper: string; role: "answer" | "alternative" | "pool" | "near" }
export interface Question {
  qid: string
  question: string
  type: string
  family: string
  /** value | values | name | names | trend | abstain | ... */
  kind: string
  tests: string | null
  answer: string | string[] | null
  value: string | null
  values: string[] | null
  steps: string[] | null
  reason: string | null
  scope: Record<string, unknown> | null
  derived_by: string | null
  /** grow50, questions from a New papers form: the answer the user asked for, and whether the written papers give it */
  user_answer?: string | string[] | null
  matches?: boolean | null
  facts: GoldFact[]
}

export interface ArmScore {
  outcomes: Record<string, number>
  cost: { calls?: number; hits?: number; tin?: number; tout?: number } | null
  median_seconds: number | null
  tags: Record<string, number> | null
  pool_shown: string | null
  by_family: Record<string, Record<string, number>> | null
}
export interface QuestionScore { qid: string; family: string; arms: Record<string, { outcome: string; text: string; calls: number | null }> }
export interface Scores { run: string; questions: number; arms: Record<string, ArmScore>; per_question: QuestionScore[]; markdown: string }

const enc = encodeURIComponent

export const listCorpora = (signal?: AbortSignal) => getJson<Corpus[]>("/api/library/corpora", undefined, signal)
export const listPapers = (corpus: string, signal?: AbortSignal) =>
  getJson<PaperRow[]>(`/api/library/${enc(corpus)}/papers`, undefined, signal)
export const getPaper = (corpus: string, paper: string, signal?: AbortSignal) =>
  getJson<Paper>(`/api/library/${enc(corpus)}/papers/${enc(paper)}`, undefined, signal)
export const listQuestionSets = (corpus: string, signal?: AbortSignal) =>
  getJson<QuestionSet[]>(`/api/library/${enc(corpus)}/questions`, undefined, signal)
export const listQuestions = (corpus: string, set: string, signal?: AbortSignal) =>
  getJson<Question[]>(`/api/library/${enc(corpus)}/questions/${enc(set)}`, undefined, signal)
export const getScores = (run: string, signal?: AbortSignal) => getJson<Scores>(`/api/library/scores/${enc(run)}`, undefined, signal)

/** The address of a paper, optionally at a fact (`fact`) or at a span of its text (`at`, Python offsets). */
export function paperLink(corpus: string, paper: string, where?: { fact?: string; at?: [number, number]; label?: string }): string {
  const q = new URLSearchParams()
  if (where?.fact) q.set("fact", where.fact)
  if (where?.at) q.set("at", `${where.at[0]}-${where.at[1]}`)
  if (where?.label) q.set("label", where.label)
  const s = q.toString()
  return `/papers/${enc(corpus)}/${enc(paper)}${s ? `?${s}` : ""}`
}
