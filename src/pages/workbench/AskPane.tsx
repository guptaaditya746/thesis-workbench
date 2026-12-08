/**
 * Workbench pane: Ask (mockup https://claude.ai/artifact/7rXgofLwWtzYNfgbqtvdMo, middle pane). A person runs evqa
 * on one question: 1 Ask (a question of the domain, or their own) -> 2 Spec cards (answer the open points, add
 * constraints) -> Lock -> 3 Find, Extract, Answer live -> the run's steps (the Run pane's views) -> 4 the score, or
 * "no gold". One job at a time (backend/webapp/evqa_ask_api.py); the job keeps running when the pane is left.
 */
import { type ReactNode, useEffect, useState } from "react"

import { type AskJob, type AskQuestion, type AskScore, isActive, MAX_ANSWERS, useAskJob, useAskQuestions, useCancel,
  useLock, useStartSpec } from "@/api/evqaAsk"
import { isConflict } from "@/api/client"
import { type QuestionScore, useRun } from "@/api/evqaRuns"
import { CardsSkeleton, ErrorState } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import { QuestionScores } from "./EvalPane"
import { PaperDrawer, type PaperSpan } from "./PaperDrawer"
import { NameLine, QuestionView } from "./RunPane"

const STEP_LABEL: Record<string, string> = { spec: "Spec", find: "Find", extract: "Extract", link: "Link", answer: "Answer" }
const STATE_STYLE: Record<string, string> = {
  waiting: "text-muted-foreground", running: "border-primary text-primary", done: "border-emerald-600/60",
  skipped: "text-muted-foreground", problem: "border-destructive text-destructive",
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3 rounded-md border p-4">
      <h2 className="flex items-center gap-3 text-base font-semibold">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function JobLine({ job, onCancel, cancelling }: { job: AskJob; onCancel: () => void; cancelling: boolean }) {
  const what = job.kind === "spec" ? "Reading the question and making the Spec…" : "Running Find, Extract and Answer…"
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-md bg-muted/50 p-3 text-sm">
      <span className="font-medium">{what}</span>
      <span className="font-mono text-xs text-muted-foreground">{job.run_id}</span>
      <Button variant="outline" className="ml-auto min-h-11" onClick={onCancel} disabled={cancelling}>
        {cancelling ? "Stopping…" : "Cancel"}</Button>
    </div>
  )
}

// ---------------------------------------------------------------- 1 ask
function AskForm({ domain, busy, onStart, pending }: { domain: string; busy: boolean; pending: boolean
  onStart: (body: { qid?: string; question?: string }) => void }) {
  const questions = useAskQuestions(domain)
  const [qid, setQid] = useState("")
  const [text, setText] = useState("")
  const list = questions.data ?? []
  const picked = list.find((q) => q.qid === qid)
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Corpus: <b className="text-foreground">{domain}</b>.</p>
      {questions.isPending && <CardsSkeleton count={1} />}
      {questions.isError && <ErrorState error={questions.error} title="Could not load this domain's questions" />}
      {questions.data && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Pick a question ({list.length})</span>
          <select className="block min-h-11 w-full rounded-md border bg-background p-2" value={qid}
            onChange={(e) => { setQid(e.target.value); setText("") }}>
            <option value="">— or type your own below —</option>
            {list.map((q) => <option key={q.qid} value={q.qid}>{q.qid}: {q.question}</option>)}
          </select>
        </label>
      )}
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Your own question</span>
        <Textarea value={text} maxLength={1000} placeholder="e.g. What number is reported for costs awarded in …?"
          onChange={(e) => { setText(e.target.value); if (e.target.value) setQid("") }} />
      </label>
      {picked && <p className="text-sm">{picked.has_gold ? <Badge variant="secondary">has a true answer</Badge>
        : <Badge variant="outline">no gold</Badge>} <span className="text-muted-foreground">{picked.split} split</span></p>}
      {!picked && text.trim() && <p className="text-sm text-muted-foreground">Your own question has no true answer, so it gets no score.</p>}
      <Button className="min-h-11" disabled={busy || pending || (!qid && !text.trim())}
        onClick={() => onStart(qid ? { qid } : { question: text.trim() })}>
        {pending ? "Starting…" : "Make the Spec"}</Button>
      {busy && <p className="text-xs text-muted-foreground">A job is running: wait for it or cancel it first.</p>}
    </div>
  )
}

// ---------------------------------------------------------------- 2 spec cards
function SpecCards({ job, card, onLock, pending }: { job: AskJob; card: AskQuestion["intent_card"]
  onLock: (answers: Record<string, string>, constraints: Record<string, string>) => void; pending: boolean }) {
  const spec = job.draft!.spec
  const asks = job.draft!.asks
  const fromCard = Object.fromEntries(card.filter((c) => asks.some((a) => a.point === c.point)).map((c) => [c.point, c.answer ?? ""]))
  const [answers, setAnswers] = useState<Record<string, string>>(fromCard)
  const [extra, setExtra] = useState<{ key: string; value: string }[]>([])
  const given = Object.entries(answers).filter(([, v]) => v.trim()).length
  const asked = new Set(asks.map((a) => a.point))
  const keyOk = (k: string) => /^[A-Za-z0-9_]{1,40}$/.test(k.trim())
  const extraOk = extra.every((c) => (!c.key.trim() && !c.value.trim()) || (keyOk(c.key) && c.value.trim()))
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border p-3">
          <h3 className="mb-1 text-sm font-semibold">What is asked</h3>
          <ul className="space-y-1 text-sm">
            <li><span className="text-muted-foreground">type:</span> <b>{spec.type}</b></li>
            {spec.subjects.map((s) => <NameLine key={s.label} role="subject" n={s} />)}
            {spec.comparator && <NameLine role="compared with" n={spec.comparator} />}
            <NameLine role="measure" n={spec.measure} />
          </ul>
        </div>
        <div className="rounded-md border p-3">
          <h3 className="mb-1 text-sm font-semibold">Fixed by the question</h3>
          {Object.keys(spec.fixed ?? {}).length === 0 ? <p className="text-sm text-muted-foreground">Nothing.</p>
            : Object.entries(spec.fixed!).map(([k, v]) => <Badge key={k} variant="secondary" className="mr-1">{k}: {v}</Badge>)}
        </div>
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Open points: your answers ({given} of at most {MAX_ANSWERS} used)</h3>
        <p className="text-xs text-muted-foreground">The Spec step takes at most {MAX_ANSWERS} answers, in this order.
          An empty box keeps the default (all values for a table point).</p>
        {asks.length === 0 && <p className="text-sm text-muted-foreground">The Spec has nothing to ask.</p>}
        {asks.map((a) => {
          const full = given >= MAX_ANSWERS && !answers[a.point]?.trim()
          return (
            <label key={a.point} className="block space-y-1 rounded-md border p-3 text-sm">
              <span className="flex flex-wrap items-center gap-2"><code className="text-xs">{a.point}</code>{a.ask}
                {fromCard[a.point] && <Badge variant="outline">filled from the question set</Badge>}</span>
              <input className="block min-h-11 w-full rounded-md border bg-background p-2 disabled:opacity-50"
                value={answers[a.point] ?? ""} disabled={full} placeholder={full ? `${MAX_ANSWERS} answers given` : "default"}
                onChange={(e) => setAnswers({ ...answers, [a.point]: e.target.value })} />
            </label>
          )
        })}
        {(spec.open_points ?? []).filter((p) => !asked.has(p.id)).map((p) => (
          <p key={p.id} className="text-sm text-muted-foreground"><code className="text-xs">{p.id}</code> not asked: {p.choice}</p>
        ))}
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Your own constraints</h3>
        <p className="text-xs text-muted-foreground">Each one is added to the slots the question fixes (a slot the question
          already fixes stays as it is). Name: letters, digits and _.</p>
        {extra.map((c, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <input aria-label={`Constraint ${i + 1} name`} placeholder="slot, e.g. court" value={c.key}
              className={cn("min-h-11 w-40 rounded-md border bg-background p-2 text-sm", c.key && !keyOk(c.key) && "border-destructive")}
              onChange={(e) => setExtra(extra.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
            <input aria-label={`Constraint ${i + 1} value`} placeholder="value, e.g. appeal" value={c.value}
              className="min-h-11 min-w-0 flex-1 rounded-md border bg-background p-2 text-sm"
              onChange={(e) => setExtra(extra.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            <Button variant="ghost" className="min-h-11" aria-label={`Remove constraint ${i + 1}`}
              onClick={() => setExtra(extra.filter((_, j) => j !== i))}>Remove</Button>
          </div>
        ))}
        <Button variant="outline" className="min-h-11" onClick={() => setExtra([...extra, { key: "", value: "" }])}>+ constraint</Button>
      </div>
      <Button className="min-h-11" disabled={pending || !extraOk} onClick={() => onLock(
        Object.fromEntries(Object.entries(answers).filter(([, v]) => v.trim())),
        Object.fromEntries(extra.filter((c) => c.key.trim() && c.value.trim()).map((c) => [c.key.trim(), c.value.trim()])))}>
        {pending ? "Locking…" : "Lock and run"}</Button>
    </div>
  )
}

// ---------------------------------------------------------------- 3 run, 4 score
function Steps({ job }: { job: AskJob }) {
  return (
    <ol aria-label="Steps" className="flex flex-wrap gap-2">
      {(job.steps ?? []).map((s) => (
        <li key={s.step} className={cn("rounded-md border px-3 py-2 text-sm", STATE_STYLE[s.state])}>
          <b>{STEP_LABEL[s.step] ?? s.step}</b> · {s.state}
          {s.state === "done" && typeof s.seconds === "number" && ` · ${s.seconds.toFixed(1)} s`}
          {s.state === "done" && typeof s.count === "number" && ` · ${s.count} out`}
        </li>
      ))}
    </ol>
  )
}

/** A paperfactory score as the Eval pane's QuestionScores reads it; L0, L2 precision and advisor do not apply. */
function asQuestionScore(qid: string, s: Extract<AskScore, { kind: "paperfactory" }>): QuestionScore {
  return { qid, type: s.type ?? "", answerable: s.answerable, facts: [], l0: null, l1: s.l1,
    l2: { recall: s.l2, precision: null }, l3: { score: null, exact: s.l3_text.exact },
    advisor: { score: null, checks: 0, mismatches: [] }, l3_text: s.l3_text,
    blame: { L0: 0, find: 0, extract: 0, answer: 0, none: 0, unscored: 0 } }
}

function scoreSlot(job: AskJob) {
  if (!job.has_gold) return { status: "no gold", body: <p className="text-sm">No gold: this question has no true answer, so there is no score.</p> }
  if (job.state !== "done") return { status: "after the run", body: <p className="text-sm text-muted-foreground">The score comes when the run is done.</p> }
  if (job.score_state?.state === "skipped") return { status: "not scored", body: <p className="text-sm">{job.score_state.note}</p> }
  const s = job.score
  if (!s) return { status: "no score", body: <p className="text-sm text-muted-foreground">No score was written.</p> }
  if (s.kind === "seed") return { status: `L3 ${s.question.l3?.score ?? 0}`, body: <QuestionScores q={s.question} /> }
  return { status: `L3 text ${s.l3_text.score ?? 0}`, body: <div className="space-y-2">
    <QuestionScores q={asQuestionScore(job.qid ?? "", s)} />
    <p className="text-xs text-muted-foreground">L3 text is the scorer's. L1 (gold papers found) and L2 (gold values
      extracted, {s.l2_values} values) are simpler stand-ins: they do not check names or quote
      positions, so they are upper bounds. "—" means it does not apply.</p></div> }
}

function RunResult({ job }: { job: AskJob }) {
  const run = useRun(job.run_id ?? "")
  const [span, setSpan] = useState<PaperSpan | null>(null)
  const progress = `${job.state}:${(job.steps ?? []).map((s) => s.state).join(",")}`
  const { refetch } = run
  useEffect(() => { void refetch() }, [progress, refetch])   // new files after each step
  const domain = job.domain ?? ""
  return (
    <div className="space-y-3">
      {run.isError && <ErrorState error={run.error} />}
      {run.data && <QuestionView run={run.data} qid={job.qid ?? ""} domain={domain} open={setSpan}
        score={scoreSlot(job)} />}
      <PaperDrawer domain={domain} span={span} onClose={() => setSpan(null)} />
    </div>
  )
}

export function AskPane({ domain, onOpenRun }: { domain: string; onOpenRun: (runId: string, qid: string) => void }) {
  const job = useAskJob()
  const start = useStartSpec()
  const lock = useLock()
  const cancel = useCancel()
  const questions = useAskQuestions(job.data?.domain ?? domain)
  const j = job.data
  const active = isActive(j)
  const card = questions.data?.find((q) => q.qid === j?.qid)?.intent_card ?? []
  const refusal = [start.error, lock.error, cancel.error].find(Boolean)
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <p className="text-sm text-muted-foreground">Run our system yourself on one question, with Claude Haiku as in the
        benchmark. One job at a time; it writes a normal run folder under runs/evqa/.</p>
      {job.isError && <ErrorState error={job.error} />}
      {refusal && <ErrorState error={refusal} title={isConflict(refusal) ? "Not now" : "That did not work"} />}
      {j && active && <JobLine job={j} cancelling={cancel.isPending} onCancel={() => cancel.mutate({})} />}
      {j && (j.state === "failed" || j.state === "cancelled") && (
        <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm">
          {j.kind === "spec" ? "The Spec step" : "The run"} {j.state === "cancelled" ? "was cancelled" : "failed"}: {j.error}
        </p>
      )}
      <Section n={1} title="Ask">
        <AskForm domain={domain} busy={active} pending={start.isPending}
          onStart={(body) => { lock.reset(); start.mutate({ domain, ...body }) }} />
      </Section>
      {j?.kind === "spec" && j.state === "done" && j.draft && (
        <Section n={2} title="Spec: check it, answer the open points, then lock">
          <p className="text-sm"><span className="text-muted-foreground">{j.qid}:</span> {j.question}</p>
          <SpecCards key={j.run_id} job={j} card={card} pending={lock.isPending}
            onLock={(answers, constraints) => lock.mutate({ run_id: j.run_id!, answers, constraints })} />
        </Section>
      )}
      {j?.kind === "run" && (
        <Section n={3} title="Find, Extract, Answer">
          <p className="text-sm"><span className="text-muted-foreground">{j.qid}:</span> {j.question}</p>
          <Steps job={j} />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {j.has_gold ? <Badge variant="secondary">has a true answer</Badge> : <Badge variant="outline">no gold</Badge>}
            <Button variant="link" onClick={() => onOpenRun(j.run_id!, j.qid!)}>Open in the Run pane</Button>
          </div>
          <RunResult job={j} />
        </Section>
      )}
    </div>
  )
}
