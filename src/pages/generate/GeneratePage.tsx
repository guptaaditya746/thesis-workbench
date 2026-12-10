/**
 * Generate: write a research idea, start the paper generator, and watch its five stages (plan, papers, check,
 * questions and gold, final checks). `?job=<id>` is the run being watched; the page asks the backend for its
 * progress every few seconds while it works. One generation at a time: when one runs, the form is switched off
 * and points at it. A finished run links to its collection.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckIcon, CircleIcon, ExternalLinkIcon, LoaderCircleIcon, PlayIcon, SquareIcon, XIcon } from "lucide-react"
import { type FormEvent, type ReactNode, useState } from "react"
import { Link, useSearchParams } from "react-router"

import { cancelGenerate, getGenerateOverview, getGenerateRun, startGenerate, type GenerateRun, type Stage } from "@/api/generate"
import { collectionLink } from "@/api/kgbench"
import { PageHeader } from "@/components/layout/PageHeader"
import { ErrorState, TableSkeleton } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { count, duration } from "@/lib/format"
import { cn } from "@/lib/utils"

const POLL = 3000
const STATE: Record<GenerateRun["state"], { label: string; tone: string }> = {
  running: { label: "Working", tone: "bg-chart-1/15" },
  done: { label: "Finished", tone: "bg-status-good/15" },
  failed: { label: "Failed", tone: "bg-status-critical/15" },
  cancelled: { label: "Cancelled", tone: "bg-muted" },
  unknown: { label: "No status", tone: "bg-muted" },
}
const STATUS: Record<string, string> = {
  ok: "Ready: everything passed the final check.",
  development_only: "Finished, but a paper still has a serious mistake: for development only.",
  insufficient_questions: "Finished, but fewer than 8 questions passed the checks.",
  integrity_failed: "Finished, but the final check found a problem.",
}
const paperName = (id: string) => id.replace(/^Paper(?=[A-Z0-9])/, "Paper ")

export default function GeneratePage() {
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const jobId = params.get("job")
  const [idea, setIdea] = useState("")
  const [papers, setPapers] = useState<string | null>(null)
  const [budget, setBudget] = useState<string | null>(null)
  const overview = useQuery({ queryKey: ["generate", "overview"], queryFn: ({ signal }) => getGenerateOverview(signal), refetchInterval: 10_000 })
  const run = useQuery({
    queryKey: ["generate", "run", jobId],
    queryFn: ({ signal }) => getGenerateRun(jobId!, signal),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data?.state === "running" ? POLL : false),
  })
  const start = useMutation({
    mutationFn: startGenerate,
    onSuccess: ({ id }) => {
      setParams({ job: id })
      void client.invalidateQueries({ queryKey: ["generate", "overview"] })
    },
  })
  const cancel = useMutation({
    mutationFn: cancelGenerate,
    onSuccess: (data) => {
      client.setQueryData(["generate", "run", data.id], data)
      void client.invalidateQueries({ queryKey: ["generate", "overview"] })
    },
  })

  const o = overview.data
  const limits = o?.limits
  const nPapers = Number(papers ?? o?.defaults.papers ?? 3)
  const nBudget = Number(budget ?? o?.defaults.total_budget ?? 3_000_000)
  const busy = o?.busy ?? null
  const valid = idea.trim().length > 0 && (!limits || (Number.isInteger(nPapers) && nPapers >= limits.papers[0] && nPapers <= limits.papers[1]
    && Number.isInteger(nBudget) && nBudget >= limits.total_budget[0] && nBudget <= limits.total_budget[1]))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid && !busy && !start.isPending) start.mutate({ idea: idea.trim(), papers: nPapers, total_budget: nBudget })
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Generate"
        description="From one research idea the generator writes made-up papers, questions about them, and a private gold answer for every question. It takes about 20 minutes." />
      <Card size="sm">
        <CardContent>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="idea" className="text-sm font-medium">Research idea</label>
              <Textarea id="idea" rows={4} maxLength={limits?.idea} value={idea} onChange={(e) => setIdea(e.target.value)}
                placeholder="Write it any way you like, short or long. For example: why does a search system that works well on short questions fail on long ones?" />
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-1.5">
                <label htmlFor="papers" className="text-sm font-medium">Papers</label>
                <Input id="papers" type="number" className="h-8 w-24" min={limits?.papers[0]} max={limits?.papers[1]} step={1}
                  value={papers ?? String(o?.defaults.papers ?? 3)} onChange={(e) => setPapers(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="budget" className="text-sm font-medium" title="The generator stops when its model calls have used this many tokens (input plus output)">Token budget</label>
                <Input id="budget" type="number" className="h-8 w-40" min={limits?.total_budget[0]} max={limits?.total_budget[1]} step={100_000}
                  value={budget ?? String(o?.defaults.total_budget ?? 3_000_000)} onChange={(e) => setBudget(e.target.value)} />
              </div>
              <Button type="submit" disabled={!valid || !!busy || start.isPending}>
                {start.isPending ? <LoaderCircleIcon className="animate-spin" data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
                Start
              </Button>
              <span className="text-xs text-muted-foreground">Model: claude-haiku-5-5. A usual run uses about 1.5 million tokens.</span>
            </div>
          </form>
          {busy && busy !== jobId && (
            <p className="mt-3 text-sm" role="status">
              The generator is working on <span className="font-mono">{busy}</span>, one collection at a time.{" "}
              <Link to={`/generate?job=${encodeURIComponent(busy)}`} className="text-primary underline">Watch it</Link>
            </p>
          )}
          {start.isError && <div className="mt-3"><ErrorState error={start.error} title="Could not start the generator" /></div>}
        </CardContent>
      </Card>

      {jobId && run.isError && <ErrorState error={run.error} title="Could not load this run" onRetry={() => void run.refetch()} />}
      {jobId && !run.data && !run.isError && <TableSkeleton rows={5} columns={3} />}
      {run.data && <RunView run={run.data} onCancel={() => cancel.mutate(run.data.id)} cancelling={cancel.isPending} />}
      {cancel.isError && <ErrorState error={cancel.error} title="Could not cancel" />}

      {o && o.jobs.length > 0 && (
        <Card size="sm">
          <CardHeader><CardTitle>Runs started here</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm" aria-label="Runs started here">
              {o.jobs.map((j) => (
                <li key={j.id} className="flex items-baseline gap-3 py-1.5">
                  <Link to={`/generate?job=${encodeURIComponent(j.id)}`} className="shrink-0 font-mono text-[13px] text-primary hover:underline"
                    aria-current={j.id === jobId || undefined}>{j.id}</Link>
                  <span className="shrink-0 text-xs text-muted-foreground">{j.state === "running" ? "working" : j.state}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground" title={j.idea}>{j.idea}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function RunView({ run, onCancel, cancelling }: { run: GenerateRun; onCancel: () => void; cancelling: boolean }) {
  const look = STATE[run.state] ?? STATE.unknown
  const share = run.tokens.budget ? Math.min(1, run.tokens.used / run.tokens.budget) : null
  return (
    <Card size="sm" aria-label={`Run ${run.id}`} aria-live="polite">
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{run.id}</span>
          <Badge variant="outline" className={cn("border-transparent text-foreground", look.tone)}>
            {run.state === "running" && <LoaderCircleIcon className="animate-spin" aria-hidden />}{look.label}
          </Badge>
          {!run.started_here && <span className="text-xs">started outside this page</span>}
          {run.can_cancel && (
            <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={onCancel} disabled={cancelling}>
              <SquareIcon data-icon="inline-start" />Cancel
            </Button>
          )}
        </CardDescription>
        <CardTitle className="text-base leading-snug">{run.idea || "(no idea text saved)"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-2 sm:grid-cols-3" aria-label="Totals">
          <Fact label={run.state === "running" ? "Time so far" : "Time"}>{duration(run.seconds)}</Fact>
          <Fact label="Tokens used" hint="Input plus output tokens of every model call so far (private/calls.jsonl)">
            {count(run.tokens.used)}{run.tokens.budget ? <span className="font-normal text-muted-foreground"> of {count(run.tokens.budget)}</span> : null}
          </Fact>
          <Fact label="Model calls">{count(run.tokens.calls)}</Fact>
        </dl>
        {share !== null && (
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Share of the token budget used"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
            <div className={cn("h-full rounded-full", share > 0.9 ? "bg-status-serious" : "bg-primary")} style={{ width: `${share * 100}%` }} />
          </div>
        )}

        <ol className="space-y-2" aria-label="Stages">
          {run.stages.map((s, i) => <StageRow key={s.id} stage={s} n={i + 1} audit={s.id === "validation" ? run : undefined} />)}
        </ol>

        {run.error && (
          <Alert variant="destructive" role="alert">
            <XIcon />
            <AlertTitle>The generator stopped with an error</AlertTitle>
            <AlertDescription><p className="break-words">{run.error}</p></AlertDescription>
          </Alert>
        )}
        {run.state === "failed" && !run.error && (
          <Alert variant="destructive" role="alert">
            <XIcon />
            <AlertTitle>The generator ended without a result</AlertTitle>
            <AlertDescription>The end of its log below says why.</AlertDescription>
          </Alert>
        )}
        {run.collection && (
          <Alert role="status">
            <CheckIcon />
            <AlertTitle>The collection is written</AlertTitle>
            <AlertDescription>
              <p>{STATUS[run.status ?? ""] ?? `Status: ${run.status}`}</p>
              <Link to={collectionLink(run.collection)} className="mt-1 inline-flex items-center gap-1 font-medium text-primary underline">
                Open {run.collection} in Collections<ExternalLinkIcon className="size-3.5" aria-hidden />
              </Link>
            </AlertDescription>
          </Alert>
        )}
        <p className="text-xs text-muted-foreground">The previews come from the run's private files. They are shown only in this inspection tool, never to an answering system.</p>
        {run.log.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm text-muted-foreground">End of the generator's log ({run.log.length} lines)</summary>
            <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap">{run.log.join("\n")}</pre>
          </details>
        )}
      </CardContent>
    </Card>
  )
}

function Fact({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-md bg-muted/50 px-3 py-2" title={hint}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{children}</dd>
    </div>
  )
}

const STAGE_WORD: Record<Stage["state"], string> = { waiting: "waiting", running: "working", done: "done", failed: "failed" }

function StageRow({ stage, n, audit }: { stage: Stage; n: number; audit?: GenerateRun }) {
  const Icon = stage.state === "done" ? CheckIcon : stage.state === "failed" ? XIcon : stage.state === "running" ? LoaderCircleIcon : CircleIcon
  const p = stage.preview
  const lines: string[] = []
  if (p.note) lines.push(p.note)
  if (stage.id === "world" && p.propositions !== undefined) {
    lines.push(`${p.propositions} statements, ${p.designs ?? 0} study designs, ${p.measurements ?? 0} measured values, ${p.links ?? 0} links between papers`)
  }
  if (stage.id === "questions") {
    if (p.candidates !== undefined) lines.push(`${p.candidates} questions written`)
    if (p.with_gold !== undefined) lines.push(`${p.with_gold} of them have a gold answer`)
  }
  if (stage.id === "validation") {
    if (p.kept !== undefined) lines.push(`${p.kept ?? 0} questions kept, ${p.rejected ?? 0} rejected, ${p.needs_review ?? 0} set aside for a person to review`)
    if (p.released !== undefined) lines.push(`${p.released} questions released`)
    if (audit?.audit) lines.push(audit.audit === "pass" ? "Final audit: passed" : `Final audit: failed (${audit.audit_failed.join(", ") || "see the manifest"})`)
  }
  return (
    <li className={cn("rounded-md border p-3", stage.state === "waiting" && "opacity-60")} aria-label={`Stage ${n}: ${stage.label}, ${STAGE_WORD[stage.state]}`}>
      <div className="flex items-center gap-2">
        <Icon aria-hidden className={cn("size-4 shrink-0", stage.state === "done" && "text-status-good", stage.state === "failed" && "text-status-critical",
          stage.state === "running" && "animate-spin text-primary", stage.state === "waiting" && "text-muted-foreground")} />
        <span className="font-medium">{n}. {stage.label}</span>
        <span className="text-xs text-muted-foreground">{STAGE_WORD[stage.state]}</span>
        {stage.seconds !== null && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{duration(stage.seconds)}</span>}
      </div>
      {(lines.length > 0 || (p.papers ?? []).length > 0) && (
        <div className="mt-1.5 space-y-1 pl-6 text-sm">
          {(p.papers ?? []).length > 0 && (
            <ul className="space-y-0.5">
              {(p.papers ?? []).map((paper) => (
                <li key={paper.id}>
                  <span className="text-muted-foreground">{paperName(paper.id)}{paper.year ? ` (${paper.year})` : ""}: </span>
                  {stage.id === "integrity"
                    ? `${paper.issues ?? 0} ${paper.issues === 1 ? "problem" : "problems"} found, ${paper.left ?? 0} left after repair`
                    : <>{paper.title}{paper.words !== undefined && <span className="text-muted-foreground tabular-nums"> · {count(paper.words)} words</span>}</>}
                </li>
              ))}
            </ul>
          )}
          {lines.map((line) => <p key={line} className="text-muted-foreground">{line}</p>)}
        </div>
      )}
    </li>
  )
}
