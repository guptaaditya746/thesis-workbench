/**
 * /api/research/ask (backend/webapp/research_api.py): the research agent answers one question over the webis100
 * papers. It reads paper.md files only; nothing here touches the answer keys.
 */
import { getJson, postJson } from "./client"

/** The corpus the agent reads (DOMAIN of research_api.py). */
export const ASK_CORPUS = "webis100"

export interface Evidence { ref: string; paper: string; start: number; end: number }
/** One piece the answer was computed from (result.used). start / end are Python offsets into the paper. */
export interface Used extends Evidence {
  obj?: string
  value?: string
  shown?: string
  label?: string
  row?: string
  col?: string
  head?: string
  caption?: string
  unit?: string
}
export interface ToolCall { call: Record<string, unknown>; result: unknown }
export interface Turn { turn: number; note?: string; calls?: ToolCall[] }
export interface Check { check: string; ok: boolean; detail?: string }
export interface AgentResult {
  status: string
  qualified?: boolean
  sentence?: string
  values?: string[]
  names?: string[]
  evidence?: Evidence[]
  result?: { used?: Used[]; checks?: Check[]; set_aside?: unknown[]; unresolved?: unknown[] } | null
  turns?: number
  trace?: Turn[]
  searches?: { tool: string; query?: string; paper?: string | null; hits?: string[] }[]
  cost?: { total?: { calls?: number; prompt_tokens?: number; completion_tokens?: number } }
  seconds?: number
}
export interface AskJob {
  id: string
  status: "queued" | "running" | "done" | "error"
  seconds: number
  question: string
  result?: AgentResult
  error?: string
}

/** The papers the agent reads, counted on disk. 0: they are not there, so a question would find no evidence. */
export const getAskCorpus = (signal?: AbortSignal) => getJson<{ corpus: string; papers: number }>("/api/research/corpus", undefined, signal)
export const ask = (question: string) => postJson<{ id: string }>("/api/research/ask", { question })
export const getAsk = (id: string, signal?: AbortSignal) =>
  getJson<AskJob>(`/api/research/ask/${encodeURIComponent(id)}`, undefined, signal)
