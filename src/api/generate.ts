/** /api/generate (backend/webapp/generate_api.py): start the paper generator on a research idea and watch it work. */
import { getJson, postJson } from "./client"

export type StageState = "waiting" | "running" | "done" | "failed"
/** A few facts of a stage's result, there as soon as the generator has written that stage. */
export interface StagePreview {
  note?: string
  /** stage "world": the planned papers; "papers": the written ones; "integrity": issues per paper */
  papers?: { id: string; title?: string; year?: number; role?: string; words?: number; issues?: number; left?: number }[]
  propositions?: number
  designs?: number
  measurements?: number
  links?: number
  candidates?: number
  with_gold?: number
  kept?: number
  rejected?: number
  needs_review?: number
  released?: number
}
export interface Stage { id: "world" | "papers" | "integrity" | "questions" | "validation"; label: string; state: StageState; seconds: number | null; preview: StagePreview }

export interface GenerateRun {
  id: string
  /** unknown: a folder without a job record or status that no longer changes */
  state: "running" | "done" | "failed" | "cancelled" | "unknown"
  /** the manifest's status once the generator has finished: ok, development_only, ... */
  status: string | null
  started: number | null
  seconds: number | null
  idea: string
  papers: number | null
  tokens: { used: number; calls: number; cost_usd: number; budget: number | null }
  stages: Stage[]
  error: string | null
  audit: "pass" | "fail" | null
  audit_failed: string[]
  /** the collection to open in Collections, once it is finished */
  collection: string | null
  started_here: boolean
  can_cancel: boolean
  log: string[]
}

export interface GenerateOverview {
  busy: string | null
  defaults: { papers: number; total_budget: number }
  limits: { papers: [number, number]; total_budget: [number, number]; idea: number }
  jobs: { id: string; state: string; started: number | null; idea: string }[]
}

const enc = encodeURIComponent

export const getGenerateOverview = (signal?: AbortSignal) => getJson<GenerateOverview>("/api/generate", undefined, signal)
export const startGenerate = (body: { idea: string; papers: number; total_budget: number }) => postJson<{ id: string }>("/api/generate", body)
export const getGenerateRun = (id: string, signal?: AbortSignal) => getJson<GenerateRun>(`/api/generate/${enc(id)}`, undefined, signal)
export const cancelGenerate = (id: string) => postJson<GenerateRun>(`/api/generate/${enc(id)}/cancel`, {})
