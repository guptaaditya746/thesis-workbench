/**
 * The Workbench Ask pane's API (/api/evqa/ask, backend/webapp/evqa_ask_api.py): a person runs evqa on one question.
 * One job at a time: POST spec makes a draft Spec, POST lock locks it and runs Find -> Extract -> Answer, GET job
 * polls the job (every 1.5 s while it runs), POST cancel stops it. A second job while one runs is a 409.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { getJson, postJson } from "./client"
import type { QuestionScore, Spec } from "./evqaRuns"

export type AskQuestion = { qid: string; question: string; split: string; has_gold: boolean
  intent_card: { point: string; answer?: string }[] }
export type AskStep = { step: "spec" | "find" | "extract" | "link" | "answer"
  state: "waiting" | "running" | "done" | "skipped" | "problem"; seconds?: number | null; count?: number | null
  error?: string }
/** kind "seed": the scorer's full question score; "paperfactory": L3 text from the scorer plus the L1/L2 stand-ins
 * of ops/bench4h_plots.py (upper bounds: names and quote positions are not checked). */
export type AskScore =
  | { kind: "seed"; question: QuestionScore }
  | { kind: "paperfactory"; type?: string; answerable?: boolean; l1: number | null; l2: number | null
      l2_values: number; l3_text: { score: number | null; exact?: boolean; claims?: number } }
export type AskJob = {
  state: "idle" | "starting" | "running" | "done" | "failed" | "cancelled"
  kind?: "spec" | "run"; run_id?: string; qid?: string; domain?: string; question?: string
  started?: number | null; ended?: number | null; error?: string | null; has_gold?: boolean
  draft?: { spec: Spec; asks: { point: string; ask: string }[] } | null
  answers?: Record<string, string>; constraints?: Record<string, string>; steps?: AskStep[]
  score_state?: { state: "scored" | "no gold" | "skipped"; note?: string } | null; score?: AskScore | null
}

export const MAX_ANSWERS = 3   // evqa/spec/build.py MAX_QUESTIONS: the Spec step uses at most this many answers
export const isActive = (j: AskJob | undefined) => j?.state === "starting" || j?.state === "running"

const key = ["evqa", "ask"]

export const useAskQuestions = (domain: string) => useQuery({ queryKey: [...key, "questions", domain],
  enabled: !!domain, queryFn: ({ signal }) => getJson<AskQuestion[]>(`/api/evqa/ask/questions/${domain}`, undefined, signal) })

export const useAskJob = () => useQuery({ queryKey: [...key, "job"],
  queryFn: ({ signal }) => getJson<AskJob>("/api/evqa/ask/job", undefined, signal),
  refetchInterval: (q) => (isActive(q.state.data) ? 1500 : false), staleTime: 0 })

function useJobMutation<B>(path: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: B) => postJson<AskJob>(path, body),
    onSuccess: (job) => { client.setQueryData([...key, "job"], job) },
  })
}

export const useStartSpec = () => useJobMutation<{ domain: string; qid?: string; question?: string }>("/api/evqa/ask/spec")
export const useLock = () =>
  useJobMutation<{ run_id: string; answers: Record<string, string>; constraints: Record<string, string> }>("/api/evqa/ask/lock")
export const useCancel = () => useJobMutation<Record<string, never>>("/api/evqa/ask/cancel")
