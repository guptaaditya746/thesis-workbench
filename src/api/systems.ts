/** /api/systems (backend/webapp/systems_api.py): run N and PaperQA2 on collections, score them, and watch the run. */
import { getJson, postJson } from "./client"

export type SystemName = "N" | "PaperQA2"
export type StepState = "waiting" | "running" | "done" | "failed"
/** queued: not started; running: being worked on; missing: the system ended without an answer for it */
export type CellState = "queued" | "running" | "answered" | "error" | "scored" | "missing"

export interface Cell {
  state: CellState
  /** the first part of the answer; `more`: it goes on (the Evaluation page has all of it) */
  answer?: string | null
  more?: boolean
  error?: string | null
  tokens?: number | null
  seconds?: number | null
  score?: { rubric_complete: boolean | null; claim_coverage: number | null; caveat_coverage: number | null; paper_pass: boolean | null; find_recall: number | null }
}
export interface Row { qid: string; collection: string; id: string; question: string; systems: Partial<Record<SystemName, Cell>> }
export interface SystemTotals { answered: number; errors: number; scored: number; complete: number; tokens: number; seconds: number }

export interface SystemsRun {
  id: string
  state: "running" | "done" | "failed" | "cancelled" | "unknown"
  started: number | null
  seconds: number | null
  systems: SystemName[]
  collections: { key: string; run: string }[]
  picked: Record<string, number>
  steps: { id: string; state: StepState; seconds: number | null; error: string | null; note: string | null }[]
  scored_on: "gpu" | "cpu" | null
  totals: { questions: number; systems: Partial<Record<SystemName, SystemTotals>> }
  questions: Row[]
  can_cancel: boolean
  log: string[]
}

export interface SystemsOverview {
  busy: string | null
  /** PaperQA2 needs the GPU of a Slurm job: `available` false switches it off, `reason` says why */
  pqa: { available: boolean; slurm_job: string; reason: string }
  defaults: { parallel: number; shards: number }
  jobs: { id: string; state: string; started: number | null; collections: string[]; systems: string[] }[]
}

export interface RunRequest { collections: string[]; questions: Record<string, string[]> | null; systems: SystemName[] }

const enc = encodeURIComponent

export const getSystemsOverview = (signal?: AbortSignal) => getJson<SystemsOverview>("/api/systems", undefined, signal)
export const startSystems = (body: RunRequest) => postJson<{ id: string }>("/api/systems/runs", body)
export const getSystemsRun = (id: string, signal?: AbortSignal) => getJson<SystemsRun>(`/api/systems/runs/${enc(id)}`, undefined, signal)
export const cancelSystems = (id: string) => postJson<SystemsRun>(`/api/systems/runs/${enc(id)}/cancel`, {})
