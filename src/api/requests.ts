/**
 * /api/requests (backend/webapp/request_api.py): the "New papers" form. A request is one research line of three
 * papers plus question + answer pairs (services/paper-factory/src/paperfactory/grow/request.py). The backend only
 * checks the form (plan only) and saves it; it never starts writing papers.
 */
import { getJson, postJson } from "./client"

export type QuestionType = "lookup" | "difference" | "best" | "trend" | "list"

export interface RequestQuestion {
  type: QuestionType
  question: string
  system?: string
  vs?: string
  on?: string
  measure?: string
  setting?: string
  above?: number
  answer?: string | string[]
}

export interface PaperRequest {
  id: string
  method: string
  followup: string
  benchmarks: string[]
  baselines: string[]
  measures: string[]
  depth: number
  year?: number | null
  notes?: string
  questions: RequestQuestion[]
}

export interface RequestOptions { folder: string; measures: string[]; types: QuestionType[]; shapes: string[]; depths: number[]; saved: PaperRequest[] }
export interface CheckResult {
  ok: boolean
  problems: string[]
  message: string
  papers: { id: string; title: string; type: string }[]
  pins: number
  saved: string | null
}

export const getRequestOptions = (signal?: AbortSignal) => getJson<RequestOptions>("/api/requests", undefined, signal)
export const checkRequest = (request: PaperRequest, save = false, overwrite = false) =>
  postJson<CheckResult>("/api/requests/check", { request, save, overwrite })
