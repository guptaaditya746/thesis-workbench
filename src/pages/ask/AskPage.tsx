/**
 * Ask: one question to the research agent (POST /api/research/ask, then poll the job). Shows the answer, the
 * evidence it cites (each row opens the paper at that span) and the steps the agent took.
 *
 * This page reads nothing but the agent's job: no question set, no answer key, no fact table. Gold must never be
 * near the answering system, so there are no example questions from the corpus here either.
 */
import { useMutation, useQuery } from "@tanstack/react-query"
import { CheckIcon, ExternalLinkIcon, LoaderCircleIcon, SendIcon, XIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { Link, useSearchParams } from "react-router"

import { paperLink } from "@/api/library"
import { ask, ASK_CORPUS, getAsk, getAskCorpus, type AgentResult, type AskJob, type Turn, type Used } from "@/api/research"
import { PageHeader } from "@/components/layout/PageHeader"
import { ErrorState } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

const MAX = 1000
const busy = (job?: AskJob) => job?.status === "queued" || job?.status === "running"

const STATUS: Record<string, string> = {
  answered: "Answered",
  not_reported: "Not reported in the papers",
  gave_up: "Gave up",
}

export default function AskPage() {
  const [params, setParams] = useSearchParams()
  const jobId = params.get("job")
  const [draft, setDraft] = useState("")
  const job = useQuery({
    queryKey: ["research", "ask", jobId],
    queryFn: ({ signal }) => getAsk(jobId!, signal),
    enabled: !!jobId,
    refetchInterval: (q) => (busy(q.state.data) ? 1500 : false),
  })
  const start = useMutation({
    mutationFn: (question: string) => ask(question),
    onSuccess: ({ id }) => setParams({ job: id }),
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const question = draft.trim()
    if (question && !start.isPending && !noPapers) start.mutate(question)
  }
  const running = start.isPending || busy(job.data)
  // an older backend has no such address: then nothing is known and asking stays on
  const corpus = useQuery({ queryKey: ["research", "corpus"], queryFn: ({ signal }) => getAskCorpus(signal), staleTime: 60_000, retry: false })
  const noPapers = corpus.data?.papers === 0

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Ask" description={`The research agent searches the ${ASK_CORPUS} papers, reads passages and tables, computes with checked code, and cites what it used.`} />
      {noPapers && (
        <Alert role="note">
          <AlertTitle>The agent has no papers to read</AlertTitle>
          <AlertDescription>
            <p>The corpus it reads ({corpus.data?.corpus ?? ASK_CORPUS}) is not on this disk, so a question would find no evidence. Asking is
              switched off. How the agent answered the questions of the current collections is on
              the <Link to="/evaluation" className="underline">Evaluation</Link> page.</p>
          </AlertDescription>
        </Alert>
      )}
      <Card size="sm">
        <CardContent>
          <form onSubmit={submit} className="space-y-2">
            <label htmlFor="question" className="text-sm font-medium">Your question</label>
            <Textarea id="question" rows={3} maxLength={MAX} value={draft} onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask about a number in the papers: a score, a difference, the best system, a trend, or a list."
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e) }} />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!draft.trim() || running || noPapers}>
                {running ? <LoaderCircleIcon className="animate-spin" data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
                Ask
              </Button>
              <span className="text-xs text-muted-foreground">Ctrl+Enter sends. An answer takes one to four minutes.</span>
            </div>
          </form>
          {start.isError && <div className="mt-3"><ErrorState error={start.error} title="Could not start the question" /></div>}
        </CardContent>
      </Card>

      {jobId && job.isError && <ErrorState error={job.error} title="Could not load this question" onRetry={() => void job.refetch()} />}
      {job.data && <JobView job={job.data} />}
    </div>
  )
}

function JobView({ job }: { job: AskJob }) {
  return (
    <div className="space-y-4" aria-live="polite">
      <Card size="sm">
        <CardHeader>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <span>Question</span>
            <span className="font-mono text-xs">{job.id}</span>
          </CardDescription>
          <CardTitle className="text-base leading-snug">{job.question}</CardTitle>
        </CardHeader>
        {busy(job) && (
          <CardContent className="flex items-center gap-2 text-sm" role="status">
            <LoaderCircleIcon className="size-4 animate-spin text-primary" aria-hidden />
            <span>{job.status === "queued" ? "Waiting to start" : "The agent is working"} ({Math.round(job.seconds)} s).</span>
            <span className="text-muted-foreground">The first question after a server start also waits for the papers to be indexed.</span>
          </CardContent>
        )}
      </Card>
      {job.status === "error" && (
        <Alert variant="destructive" role="alert">
          <XIcon />
          <AlertTitle>The agent failed</AlertTitle>
          <AlertDescription>{job.error ?? "Unknown error"}</AlertDescription>
        </Alert>
      )}
      {job.status === "done" && job.result && <ResultView result={job.result} seconds={job.seconds} />}
    </div>
  )
}

function ResultView({ result, seconds }: { result: AgentResult; seconds: number }) {
  const used: Used[] = result.result?.used?.length ? result.result.used : (result.evidence ?? [])
  const checks = result.result?.checks ?? []
  const trace = result.trace ?? []
  const cost = result.cost?.total
  return (
    <>
      <Card aria-label="Answer">
        <CardHeader>
          <CardDescription className="flex flex-wrap items-center gap-2">
            <Badge variant={result.status === "answered" ? "default" : "outline"}>{STATUS[result.status] ?? result.status}</Badge>
            {result.qualified && <Badge variant="outline">with a caveat</Badge>}
            <span className="text-xs tabular-nums">
              {result.turns ?? trace.length} steps · {cost?.calls ?? "?"} model calls · {Math.round(result.seconds ?? seconds)} s
            </span>
          </CardDescription>
          <CardTitle className="text-lg leading-snug font-semibold">{result.sentence || "The agent gave no answer."}</CardTitle>
        </CardHeader>
        {((result.values?.length ?? 0) > 0 || (result.names?.filter(Boolean).length ?? 0) > 0) && (
          <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
            {(result.values?.length ?? 0) > 0 && (
              <div><span className="text-muted-foreground">Value: </span><span className="font-semibold tabular-nums">{result.values!.join(", ")}</span></div>
            )}
            {(result.names?.filter(Boolean).length ?? 0) > 0 && (
              <div><span className="text-muted-foreground">Name: </span><span className="font-semibold">{result.names!.filter(Boolean).join(", ")}</span></div>
            )}
          </CardContent>
        )}
      </Card>

      <Tabs defaultValue="evidence">
        <TabsList>
          <TabsTrigger value="evidence">Evidence<span className="text-xs text-muted-foreground tabular-nums">{used.length}</span></TabsTrigger>
          <TabsTrigger value="steps">Steps<span className="text-xs text-muted-foreground tabular-nums">{trace.length}</span></TabsTrigger>
          <TabsTrigger value="checks">Checks<span className="text-xs text-muted-foreground tabular-nums">{checks.length}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="evidence">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Cited evidence</CardTitle>
              <CardDescription>The exact places in the papers the answer rests on. Open one to see it in the paper.</CardDescription>
            </CardHeader>
            <CardContent>
              {used.length === 0 ? <p className="text-sm text-muted-foreground">The answer cites no passage.</p> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-36">Reference</TableHead>
                      <TableHead className="w-24">Quoted</TableHead>
                      <TableHead>Where</TableHead>
                      <TableHead className="w-28 text-right">Paper</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {used.map((u, i) => (
                      <TableRow key={`${u.ref}-${i}`}>
                        <TableCell className="font-mono text-xs">{u.ref}</TableCell>
                        <TableCell className="font-semibold tabular-nums">{u.shown || u.value || "-"}</TableCell>
                        <TableCell className="max-w-0 whitespace-normal text-muted-foreground">{whereText(u)}</TableCell>
                        <TableCell className="text-right">
                          <Link to={paperLink(ASK_CORPUS, u.paper, { at: [Number(u.start), Number(u.end)], label: u.ref })}
                            className="inline-flex items-center gap-1 text-primary hover:underline" aria-label={`Open ${u.ref} in paper ${u.paper}`}>
                            {u.paper}<ExternalLinkIcon className="size-3.5" aria-hidden />
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="steps">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Steps</CardTitle>
              <CardDescription>Each step is one model call: a short note, then the tools it asked for.</CardDescription>
            </CardHeader>
            <CardContent>
              {trace.length === 0 ? <p className="text-sm text-muted-foreground">No steps were recorded.</p>
                : <ol className="space-y-3">{trace.map((t, i) => <Step key={i} turn={t} n={i + 1} />)}</ol>}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="checks">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Checks</CardTitle>
              <CardDescription>Code checks the answer before it is shown; no model is involved.</CardDescription>
            </CardHeader>
            <CardContent>
              {checks.length === 0 ? <p className="text-sm text-muted-foreground">No checks were recorded.</p> : (
                <ul className="space-y-1.5 text-sm">
                  {checks.map((c) => (
                    <li key={c.check} className="flex items-start gap-2">
                      {c.ok ? <CheckIcon className="mt-0.5 size-4 shrink-0 text-status-good" aria-label="passed" />
                        : <XIcon className="mt-0.5 size-4 shrink-0 text-status-critical" aria-label="failed" />}
                      <span>{c.check}{c.detail ? <span className="text-muted-foreground"> · {c.detail}</span> : null}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  )
}

function whereText(u: Used): string {
  const parts = [u.label, u.head, u.caption].filter(Boolean)
  return parts.length ? parts.join(" · ") : (u.obj ?? `characters ${u.start} to ${u.end}`)
}

function callText(call: Record<string, unknown>): string {
  const { tool: _tool, ...rest } = call
  return Object.entries(rest).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ")
}

function Step({ turn, n }: { turn: Turn; n: number }) {
  return (
    <li className="rounded-md border p-3">
      <div className="flex items-baseline gap-2 text-sm">
        <span className="shrink-0 font-medium">Step {turn.turn ?? n}</span>
        {turn.note && <span className="min-w-0 text-muted-foreground">{turn.note}</span>}
      </div>
      {(turn.calls ?? []).map((c, i) => {
        const result = typeof c.result === "string" ? c.result : JSON.stringify(c.result, null, 2)
        return (
          <details key={i} className="mt-2 text-sm">
            <summary className="flex min-w-0 items-center gap-2">
              <Badge variant="secondary" className="font-mono">{String(c.call.tool ?? "tool")}</Badge>
              <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{callText(c.call)}</span>
            </summary>
            <pre className="mt-1 max-h-72 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap">{result}</pre>
          </details>
        )
      })}
    </li>
  )
}
