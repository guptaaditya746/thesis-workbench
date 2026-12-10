/**
 * Run systems: pick collections, questions and the answering systems (N, PaperQA2), start the run, and watch it:
 * every question per system (queued, working, answered, scored), the answer as it arrives, tokens and time.
 * `?job=<id>` is the run being watched. One run at a time. PaperQA2 needs the GPU of a Slurm job; when that job is
 * gone the page says so and PaperQA2 cannot be picked. The systems get only the public papers and the question
 * texts; scoring against the private gold happens after they are done, and the result is on the Evaluation page.
 */
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckIcon, CircleIcon, ExternalLinkIcon, LoaderCircleIcon, PlayIcon, SquareIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import { type FormEvent, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"

import { evaluationLink, getCollection, listCollections } from "@/api/kgbench"
import { cancelSystems, getSystemsOverview, getSystemsRun, startSystems, type Cell, type SystemName, type SystemsRun } from "@/api/systems"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { count, duration } from "@/lib/format"
import { cn } from "@/lib/utils"

const POLL = 4000
const READY = ["ok", "development_only", "insufficient_questions", "integrity_failed"]
const SYSTEMS: { id: SystemName; label: string; hint: string }[] = [
  { id: "N", label: "N", hint: "The research agent of this thesis (up to 50 steps per question, claude-haiku-5-5)." },
  { id: "PaperQA2", label: "PaperQA2", hint: "The baseline agent, same model; its search index is built on a GPU." },
]
const STEP: Record<string, string> = { library: "Copy the public papers and questions", N: "N answers", PaperQA2: "PaperQA2 answers", score: "Score the answers" }
const STEP_WORD = { waiting: "waiting", running: "working", done: "done", failed: "failed" } as const
const RUN_STATE: Record<SystemsRun["state"], { label: string; tone: string }> = {
  running: { label: "Working", tone: "bg-chart-1/15" },
  done: { label: "Finished", tone: "bg-status-good/15" },
  failed: { label: "Finished with a problem", tone: "bg-status-critical/15" },
  cancelled: { label: "Cancelled", tone: "bg-muted" },
  unknown: { label: "No status", tone: "bg-muted" },
}

export default function RunSystemsPage() {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const jobId = params.get("job")
  const [picked, setPicked] = useState<string[]>([])
  const [some, setSome] = useState(false)
  const [questions, setQuestions] = useState<Record<string, string[]>>({})
  const [systems, setSystems] = useState<SystemName[]>(["N", "PaperQA2"])

  const overview = useQuery({ queryKey: ["systems", "overview"], queryFn: ({ signal }) => getSystemsOverview(signal), refetchInterval: 15_000 })
  const collections = useQuery({ queryKey: ["kgbench", "collections"], queryFn: ({ signal }) => listCollections(signal) })
  const ready = useMemo(() => (collections.data ?? []).filter((c) => READY.includes(c.status) && (c.questions ?? 0) > 0), [collections.data])
  // the questions of the picked collections, only when single questions are picked
  const details = useQueries({
    queries: (some ? picked : []).map((run) => ({ queryKey: ["kgbench", "collection", run], queryFn: () => getCollection(run), staleTime: 60_000 })),
  })
  const run = useQuery({
    queryKey: ["systems", "run", jobId],
    queryFn: ({ signal }) => getSystemsRun(jobId!, signal),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data?.state === "running" ? POLL : false),
  })
  const start = useMutation({
    mutationFn: startSystems,
    onSuccess: ({ id }) => {
      setParams({ job: id })
      void client.invalidateQueries({ queryKey: ["systems", "overview"] })
    },
  })
  const cancel = useMutation({
    mutationFn: cancelSystems,
    onSuccess: (data) => {
      client.setQueryData(["systems", "run", data.id], data)
      void client.invalidateQueries({ queryKey: ["systems", "overview"] })
    },
  })

  const o = overview.data
  const pqaOff = o ? !o.pqa.available : false
  const chosen = systems.filter((s) => !(s === "PaperQA2" && pqaOff))
  const busy = o?.busy ?? null
  const total = picked.reduce((n, id) => n + (some ? (questions[id]?.length ?? 0) : (ready.find((c) => c.id === id)?.questions ?? 0)), 0)
  const valid = picked.length > 0 && chosen.length > 0 && total > 0 && (!some || picked.every((id) => (questions[id]?.length ?? 0) > 0))
  const toggle = <T,>(list: T[], item: T, on: boolean) => (on ? [...new Set([...list, item])] : list.filter((x) => x !== item))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid || busy || start.isPending) return
    start.mutate({ collections: picked, systems: chosen, questions: some ? Object.fromEntries(picked.map((id) => [id, questions[id] ?? []])) : null })
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <PageHeader title="Run systems"
        description="Two systems answer the questions of the collections you pick. Each gets only the question and the papers. Then a scorer compares the answers with the private gold." />
      {o && pqaOff && (
        <Alert role="note" aria-label="PaperQA2 is switched off">
          <TriangleAlertIcon />
          <AlertTitle>PaperQA2 is switched off</AlertTitle>
          <AlertDescription>{o.pqa.reason || `Slurm job ${o.pqa.slurm_job} is not running.`} N can still run.</AlertDescription>
        </Alert>
      )}
      <Card size="sm">
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">1. Collections</legend>
              {collections.isError ? <ErrorState error={collections.error} onRetry={() => void collections.refetch()} />
                : !collections.data ? <TableSkeleton rows={3} columns={2} />
                : ready.length === 0 ? <p className="text-sm text-muted-foreground">No finished collection with questions yet. Make one on the Generate page.</p>
                : (
                  <>
                    <div className="flex gap-3 text-sm">
                      <button type="button" className="text-primary hover:underline" onClick={() => setPicked(ready.map((c) => c.id))}>Pick all</button>
                      <button type="button" className="text-primary hover:underline" onClick={() => setPicked([])}>Pick none</button>
                    </div>
                    <ul className="grid max-h-56 gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3" aria-label="Collections">
                      {ready.map((c) => (
                        <li key={c.id}>
                          <label className="flex items-center gap-2 text-sm" title={c.idea}>
                            <Checkbox checked={picked.includes(c.id)} onCheckedChange={(v) => setPicked((p) => toggle(p, c.id, v === true))} />
                            <span className="truncate font-mono text-[13px]">{c.id}</span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{c.questions} questions</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">2. Questions</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm" role="radiogroup" aria-label="Which questions">
                <label className="flex items-center gap-2"><input type="radio" name="which" checked={!some} onChange={() => setSome(false)} />All questions of the picked collections</label>
                <label className="flex items-center gap-2"><input type="radio" name="which" checked={some} onChange={() => setSome(true)} />Only the ones I tick</label>
              </div>
              {some && picked.length === 0 && <p className="text-sm text-muted-foreground">Pick a collection first.</p>}
              {some && picked.map((id, i) => {
                const data = details[i]?.data
                const mine = questions[id] ?? []
                return (
                  <details key={id} open={picked.length <= 2} className="rounded-md border p-2">
                    <summary className="cursor-pointer text-sm"><span className="font-mono text-[13px]">{id}</span>
                      <span className="ml-2 text-xs text-muted-foreground tabular-nums">{mine.length} of {data?.questions.length ?? "…"} ticked</span></summary>
                    {!data ? <p className="p-2 text-sm text-muted-foreground">Loading the questions…</p> : (
                      <ul className="mt-1 max-h-64 space-y-1 overflow-y-auto" aria-label={`Questions of ${id}`}>
                        {data.questions.map((q) => (
                          <li key={q.id}>
                            <label className="flex items-start gap-2 text-sm">
                              <Checkbox className="mt-0.5" checked={mine.includes(q.id)}
                                onCheckedChange={(v) => setQuestions((all) => ({ ...all, [id]: toggle(all[id] ?? [], q.id, v === true) }))} />
                              <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">{q.id}</span>
                              <span>{q.question}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </details>
                )
              })}
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">3. Systems</legend>
              <div className="flex flex-wrap gap-x-8 gap-y-2">
                {SYSTEMS.map((s) => {
                  const off = s.id === "PaperQA2" && pqaOff
                  return (
                    <label key={s.id} className={cn("flex items-start gap-2 text-sm", off && "opacity-60")}>
                      <Checkbox className="mt-0.5" disabled={off} checked={!off && systems.includes(s.id)} aria-label={s.label}
                        onCheckedChange={(v) => setSystems((list) => toggle(list, s.id, v === true))} />
                      <span><span className="font-medium">{s.label}</span><span className="block text-xs text-muted-foreground">{off ? "Switched off: its GPU job is not running." : s.hint}</span></span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!valid || !!busy || start.isPending}>
                {start.isPending ? <LoaderCircleIcon className="animate-spin" data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
                Start
              </Button>
              <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {picked.length} {picked.length === 1 ? "collection" : "collections"}, {total} {total === 1 ? "question" : "questions"}, {chosen.length} {chosen.length === 1 ? "system" : "systems"}
              </span>
            </div>
          </form>
          {busy && busy !== jobId && (
            <p className="mt-3 text-sm" role="status">
              The systems are working on <span className="font-mono">{busy}</span>, one run at a time.{" "}
              <Link to={`/run?job=${encodeURIComponent(busy)}`} className="text-primary underline">Watch it</Link>
            </p>
          )}
          {start.isError && <div className="mt-3"><ErrorState error={start.error} title="Could not start the run" /></div>}
        </CardContent>
      </Card>

      {jobId && run.isError && <ErrorState error={run.error} title="Could not load this run" onRetry={() => void run.refetch()} />}
      {jobId && !run.data && !run.isError && <TableSkeleton rows={6} columns={4} />}
      {run.data && <RunView run={run.data} onCancel={() => cancel.mutate(run.data.id)} cancelling={cancel.isPending} />}
      {cancel.isError && <ErrorState error={cancel.error} title="Could not cancel" />}

      {o && o.jobs.length > 0 && (
        <Card size="sm">
          <CardHeader><CardTitle>Earlier runs</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm" aria-label="Earlier runs">
              {o.jobs.map((j) => (
                <li key={j.id} className="flex items-baseline gap-3 py-1.5">
                  <Link to={`/run?job=${encodeURIComponent(j.id)}`} className="shrink-0 font-mono text-[13px] text-primary hover:underline"
                    aria-current={j.id === jobId || undefined}>{j.id}</Link>
                  <span className="shrink-0 text-xs text-muted-foreground">{j.state === "running" ? "working" : j.state}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{j.systems.join(" + ")} on {j.collections.join(", ")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function RunView({ run, onCancel, cancelling }: { run: SystemsRun; onCancel: () => void; cancelling: boolean }) {
  const look = RUN_STATE[run.state] ?? RUN_STATE.unknown
  const scored = run.steps.find((s) => s.id === "score")?.state === "done"
  return (
    <Card size="sm" aria-label={`Run ${run.id}`}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{run.id}</span>
          <Badge variant="outline" className={cn("border-transparent text-foreground", look.tone)}>
            {run.state === "running" && <LoaderCircleIcon className="animate-spin" aria-hidden />}{look.label}
          </Badge>
          <span className="text-xs tabular-nums">{duration(run.seconds)}</span>
          {run.can_cancel && (
            <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={onCancel} disabled={cancelling}>
              <SquareIcon data-icon="inline-start" />Cancel
            </Button>
          )}
        </CardDescription>
        <CardTitle className="text-base leading-snug">
          {run.systems.join(" and ")} on {run.collections.map((c) => c.run).join(", ") || "…"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="Steps">
          {run.steps.map((s) => {
            const Icon = s.state === "done" ? CheckIcon : s.state === "failed" ? XIcon : s.state === "running" ? LoaderCircleIcon : CircleIcon
            return (
              <li key={s.id} className={cn("rounded-md border p-2 text-sm", s.state === "waiting" && "opacity-60")} aria-label={`${STEP[s.id] ?? s.id}: ${STEP_WORD[s.state]}`}>
                <div className="flex items-center gap-2">
                  <Icon aria-hidden className={cn("size-4 shrink-0", s.state === "done" && "text-status-good", s.state === "failed" && "text-status-critical",
                    s.state === "running" && "animate-spin text-primary", s.state === "waiting" && "text-muted-foreground")} />
                  <span className="font-medium">{STEP[s.id] ?? s.id}</span>
                  {s.seconds !== null && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{duration(s.seconds)}</span>}
                </div>
                {s.error && <p className="mt-1 text-xs break-words text-status-critical">{s.error}</p>}
                {s.note && <p className="mt-1 text-xs text-muted-foreground">{s.note}</p>}
              </li>
            )
          })}
        </ol>

        <div className={cn("grid gap-3", run.systems.length > 1 && "md:grid-cols-2")} aria-label="Totals">
          {run.systems.map((s) => {
            const t = run.totals.systems[s]
            return (
              <section key={s} aria-label={`Totals of ${s}`} className="rounded-md bg-muted/50 p-3 text-sm">
                <h3 className="font-semibold">{s}</h3>
                <p className="tabular-nums">
                  <span className="text-lg font-semibold">{(t?.answered ?? 0) + (t?.errors ?? 0)}</span> of {run.totals.questions} answered
                  {t?.errors ? <span className="text-status-critical"> ({t.errors} with an error)</span> : null}
                  {" · "}{t?.scored ?? 0} scored{t && t.scored > 0 ? `, ${t.complete} complete` : ""}
                </p>
                <p className="text-muted-foreground tabular-nums" title="Cost: tokens of the model calls (input plus output) and the time the system worked">
                  {count(t?.tokens ?? 0)} tokens · {duration(t?.seconds ?? 0)} of work</p>
              </section>
            )
          })}
        </div>

        {scored && (
          <Alert role="status">
            <CheckIcon />
            <AlertTitle>The answers are scored{run.scored_on === "cpu" ? " (on this machine's CPU)" : ""}</AlertTitle>
            <AlertDescription>
              <p>The full answers and the scorer's results are on the Evaluation page, as evaluation <span className="font-mono">{run.id}</span>:</p>
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {run.collections.map((c) => (
                  <li key={c.run}>
                    <Link to={`${evaluationLink(c.run)}?eval=${encodeURIComponent(run.id)}`} className="inline-flex items-center gap-1 font-medium text-primary underline">
                      {c.run}<ExternalLinkIcon className="size-3.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {run.questions.length === 0 ? (
          <EmptyState className="p-4" title={run.state === "running" ? "Getting the papers and questions ready" : "No questions in this run"} />
        ) : (
          <Table aria-label="Questions">
            <TableHeader>
              <TableRow>
                <TableHead className="w-44">Collection</TableHead>
                <TableHead className="w-12">Id</TableHead>
                <TableHead className="w-[22%]">Question</TableHead>
                {run.systems.map((s) => <TableHead key={s}>{s}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {run.questions.map((q) => (
                <TableRow key={q.qid}>
                  <TableCell className="align-top font-mono text-xs break-all whitespace-normal text-muted-foreground">{q.collection}</TableCell>
                  <TableCell className="align-top font-mono text-xs text-muted-foreground">{q.id}</TableCell>
                  <TableCell className="align-top whitespace-normal">{q.question}</TableCell>
                  {run.systems.map((s) => <TableCell key={s} className="align-top whitespace-normal"><CellView cell={q.systems[s]} name={`${s} on ${q.qid}`} /></TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {run.log.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">End of the run's log ({run.log.length} lines)</summary>
            <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap">{run.log.join("\n")}</pre>
          </details>
        )}
      </CardContent>
    </Card>
  )
}

const CELL: Record<Cell["state"], { label: string; tone: string; hint: string }> = {
  queued: { label: "queued", tone: "bg-transparent text-muted-foreground border-dashed border-border", hint: "Waiting for its turn." },
  running: { label: "working", tone: "bg-chart-1/15", hint: "The system is on this question now." },
  answered: { label: "answered", tone: "bg-muted", hint: "There is an answer. It is not scored yet." },
  error: { label: "error", tone: "bg-status-serious/20", hint: "The system failed on this question." },
  scored: { label: "scored", tone: "bg-status-good/15", hint: "Answered and compared with the gold." },
  missing: { label: "no answer", tone: "bg-status-warning/25", hint: "The system ended without an answer for this question." },
}

function CellView({ cell, name }: { cell: Cell | undefined; name: string }) {
  if (!cell) return <span className="text-muted-foreground">-</span>
  const look = CELL[cell.state]
  const s = cell.score
  const verdict = !s ? null : s.rubric_complete ? "complete" : (s.claim_coverage ?? 0) > 0 || (s.caveat_coverage ?? 0) > 0 ? "partly" : "missed"
  return (
    <div className="space-y-1" aria-label={name}>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" title={look.hint} className={cn("border-transparent text-foreground", look.tone)}>
          {cell.state === "running" && <LoaderCircleIcon className="animate-spin" aria-hidden />}{look.label}
        </Badge>
        {verdict && (
          <Badge variant="outline" title="The scorer's result (rubric complete: every required point and caveat, nothing wrong)"
            className={cn("border-transparent text-foreground", verdict === "complete" ? "bg-status-good/15" : verdict === "partly" ? "bg-status-warning/25" : "bg-status-critical/15")}>
            {verdict}
          </Badge>
        )}
        {(cell.seconds != null || cell.tokens != null) && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {[cell.seconds != null ? duration(cell.seconds) : null, cell.tokens != null ? `${count(cell.tokens)} tokens` : null].filter(Boolean).join(" · ")}
          </span>
        )}
      </div>
      {cell.answer && <p className="text-sm leading-snug break-words">{cell.answer}{cell.more ? "…" : ""}</p>}
      {cell.error && <p className="text-xs break-words text-status-critical">{cell.error}</p>}
    </div>
  )
}
