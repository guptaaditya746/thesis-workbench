/**
 * /api/kgbench (backend/webapp/kgbench_api.py): the collections of the current generator (paperfactory.kgbench),
 * their papers and questions, the private gold and the answers and scores of the answering systems. Read-only.
 */
import { getJson } from "./client"

/** ok | development_only | insufficient_questions | integrity_failed | failed (from the manifest), in_progress (no manifest yet), unknown */
export type CollectionStatus = "ok" | "development_only" | "insufficient_questions" | "integrity_failed" | "failed" | "in_progress" | "unknown"

export interface CollectionRow {
  id: string
  status: CollectionStatus
  /** the last finished step of a run that is still being made */
  stage: string | null
  failed_stage: string | null
  error: string | null
  idea: string
  model: string | null
  seconds: number | null
  papers: number
  /** null: no questions file yet */
  questions: number | null
  has_gold: boolean
  review_queue: number | null
  rejected: number | null
}

export interface CollectionPaper { id: string; file: string; title: string; text: string }
export interface PublicQuestion { id: string; question: string }
export interface Collection extends Omit<CollectionRow, "papers" | "questions"> { papers: CollectionPaper[]; questions: PublicQuestion[] }

/** Evidence ids: the inner list is "all of these together", the outer list "any one of these groups". */
export type EvidenceSets = string[][]
export interface GoldItem { id?: string; text: string; evidence_sets: EvidenceSets }
export interface GoldQuestion {
  id: string
  category: string
  reference_answer: string
  verdict: string | null
  min_papers: number | null
  required_propositions: GoldItem[]
  essential_qualifications: GoldItem[]
  optional_context: GoldItem[]
  unjustified_conclusions: string[]
  flags: string[]
}
/** `start`/`end` are Python offsets into the paper text (see lib/offsets.ts); `ok`: the quote still sits there. */
export interface Evidence { id: string; paper: string; section: string; quote: string; start: number; end: number; ok: boolean }
export interface Gold { collection: string; private: true; note: string; questions: GoldQuestion[]; evidence: Record<string, Evidence> }

/** One answering system in one evaluation, with its totals. `format`: which scorer wrote the report. */
export interface Arm {
  id: string
  family: string
  variant: string
  answers: number
  scored: boolean
  format: "kgbench" | "numbers" | null
  report: string | null
  questions?: number | null
  answer_scorable?: number | null
  paper_scorable?: number | null
  retrieval_scorable?: number | null
  paper_pass?: number | null
  complete_evidence?: number | null
  median_find_recall?: number | null
  mean_claim_coverage?: number | null
  mean_caveat_coverage?: number | null
  answers_with_contradiction?: number | null
  answers_with_listed_overclaim?: number | null
  rubric_complete?: number | null
  right?: number | null
}

export interface Judged { text: string; entailment: boolean; contradiction: boolean }
export interface Score {
  format: "kgbench" | "numbers"
  scorable: boolean
  paper_pass?: boolean | null
  find_recall?: number | null
  complete_evidence?: boolean | null
  unneeded_papers?: string[]
  find_note?: string | null
  claim_coverage?: number | null
  caveat_coverage?: number | null
  contradiction?: boolean | null
  overclaim?: boolean | null
  rubric_complete?: boolean | null
  claims?: Judged[]
  caveats?: Judged[]
  overclaims?: Judged[]
  right?: boolean
  checks?: Record<string, boolean>
  cited_f1?: number | null
  type?: string | null
}
export interface Cite { evidence_id: string; paper: string | null; start: number | null; end: number | null; start_line: number | null; end_line: number | null; quote: string }
export interface Claim { id: string; text: string; type: string | null; cites: Cite[] }
export interface SystemAnswer {
  answer: string | null; status: string | null; error: string | null; seconds: number | null; score: Score | null
  /** only the redesigned System N: each claim with the passages it cites, and what stayed open */
  claims?: Claim[]
  unresolved?: string[]
}
export interface EvaluatedQuestion { id: string; question: string; arms: Record<string, SystemAnswer> }
export interface EvaluationRun { id: string; arms: Arm[]; own_questions: boolean; questions: EvaluatedQuestion[] }
export interface Evaluation { collection: string; private: true; note: string; questions: number; runs: EvaluationRun[] }
export interface EvaluationRow {
  id: string
  status: CollectionStatus
  idea: string
  questions: number | null
  runs: Omit<EvaluationRun, "questions">[]
}

const enc = encodeURIComponent

export const listCollections = (signal?: AbortSignal) => getJson<CollectionRow[]>("/api/kgbench/collections", undefined, signal)
export const getCollection = (run: string, signal?: AbortSignal) => getJson<Collection>(`/api/kgbench/collections/${enc(run)}`, undefined, signal)
export const getGold = (run: string, signal?: AbortSignal) => getJson<Gold>(`/api/kgbench/collections/${enc(run)}/gold`, undefined, signal)
export const getEvaluation = (run: string, signal?: AbortSignal) =>
  getJson<Evaluation>(`/api/kgbench/collections/${enc(run)}/evaluation`, undefined, signal)
export const listEvaluations = (signal?: AbortSignal) => getJson<EvaluationRow[]>("/api/kgbench/evaluation", undefined, signal)

export const collectionLink = (run: string, q?: string) => `/collections/${enc(run)}${q ? `?q=${enc(q)}` : ""}`
export const evaluationLink = (run: string, q?: string) => `/evaluation/${enc(run)}${q ? `?q=${enc(q)}` : ""}`
