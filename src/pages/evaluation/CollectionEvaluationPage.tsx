/**
 * Evaluation of one collection: the totals of each answering system, then per question the answers side by side
 * (N beside PaperQA2) with what the scorer found: paper pass, find, claim and caveat coverage, rubric complete.
 * Everything is read from the answer and score files that exist; a system without files shows "not run yet".
 * `?eval=` picks the evaluation when there are several (a practice and a test run, an older question set),
 * `?q=` the question.
 */
import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, CheckIcon, FileTextIcon, MinusIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import {
  collectionLink, getEvaluation, getGold, type Arm, type Claim, type EvaluatedQuestion, type EvaluationRun, type Judged, type Score, type SystemAnswer,
} from "@/api/kgbench"
import { PrivateNote } from "@/components/kgbench/status"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import { outcomeOf, percent, SYSTEMS } from "./outcome"

/** The two systems every evaluation is expected to have: a missing one is shown as "not run yet". */
const EXPECTED = ["N", "PaperQA2"]
interface Column { id: string; family: string; arm?: Arm }

function columns(run: EvaluationRun | undefined): Column[] {
  const arms = run?.arms ?? []
  const out: Column[] = arms.map((arm) => ({ id: arm.id, family: arm.family, arm }))
  for (const family of EXPECTED) if (!arms.some((a) => a.family === family)) out.push({ id: family, family })
  const rank = (family: string) => (EXPECTED.includes(family) ? EXPECTED.indexOf(family) : EXPECTED.length)
  return out.sort((a, b) => rank(a.family) - rank(b.family) || a.id.localeCompare(b.id))
}

const grid = (n: number) => (n <= 1 ? "" : n === 2 ? "md:grid-cols-2" : "md:grid-cols-2 2xl:grid-cols-3")

export default function CollectionEvaluationPage() {
  const { run = "" } = useParams()
  const [params, setParams] = useSearchParams()
  const query = useQuery({ queryKey: ["kgbench", "evaluation", run], queryFn: ({ signal }) => getEvaluation(run, signal), refetchInterval: 60_000 })
  // the reference answers; a collection without gold (still being made) answers 404, which only hides them
  const gold = useQuery({ queryKey: ["kgbench", "gold", run], queryFn: ({ signal }) => getGold(run, signal) })
  const data = query.data
  const evaluation = data?.runs.find((r) => r.id === params.get("eval")) ?? data?.runs.find((r) => r.own_questions) ?? data?.runs[0]
  const cols = columns(evaluation)
  const picked = evaluation?.questions.find((q) => q.id === params.get("q")) ?? evaluation?.questions[0]
  const put = (values: Record<string, string | null>) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(values)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    return next
  }, { replace: true })

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
      <Link to="/evaluation"><ArrowLeftIcon data-icon="inline-start" />Evaluation of all collections</Link>
    </Button>
  )
  if (query.isError) return <div className="mx-auto max-w-3xl space-y-3">{back}<ErrorState error={query.error} onRetry={() => void query.refetch()} /></div>
  if (!data) return <div className="mx-auto max-w-3xl space-y-3">{back}<TableSkeleton rows={10} /></div>

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <div>
        {back}
        <PageHeader title={<>Evaluation of <span className="font-mono text-lg break-all">{data.collection}</span></>} docTitle={`Evaluation of ${data.collection}`}
          description={`${data.questions} ${data.questions === 1 ? "question" : "questions"}. Each system gets only the question and the papers.`}
          actions={<Button asChild variant="outline" size="sm"><Link to={collectionLink(data.collection)}><FileTextIcon data-icon="inline-start" />Papers and gold</Link></Button>} />
        <PrivateNote>The scores and the gold reference answers are shown only in this inspection tool. No answering system ever sees them.</PrivateNote>
      </div>

      {data.runs.length > 1 && evaluation && (
        <Tabs value={evaluation.id} onValueChange={(v) => put({ eval: v, q: null })}>
          <TabsList aria-label="Evaluation">
            {data.runs.map((r) => <TabsTrigger key={r.id} value={r.id} title={r.own_questions ? "On the collection's own questions" : "On an older, separate question set"}>{r.id}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      )}

      <section aria-label="Summary" className={cn("grid gap-4", grid(cols.length))}>
        {cols.map((col) => <ArmCard key={col.id} column={col} total={evaluation?.questions.length ?? data.questions} />)}
      </section>

      {!evaluation ? (
        <EmptyState title="Not run yet" description="No answer or score files exist for this collection. They appear here as soon as an evaluation writes them." />
      ) : evaluation.questions.length === 0 ? (
        <EmptyState title="No questions in this evaluation" />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[26rem_minmax(0,1fr)]">
          <Card size="sm" className="xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)]">
            <CardHeader>
              <CardTitle>Questions</CardTitle>
              <CardDescription>{cols.map((col) => col.id).join(" · ")}</CardDescription>
            </CardHeader>
            <CardContent className="min-h-0 overflow-y-auto">
              <ul className="divide-y text-sm" aria-label="Questions">
                {evaluation.questions.map((q) => (
                  <li key={q.id}>
                    <button type="button" aria-current={q.id === picked?.id || undefined} onClick={() => put({ q: q.id })}
                      className={cn("block w-full rounded-sm px-1.5 py-1.5 text-left hover:bg-muted", q.id === picked?.id && "bg-muted")}>
                      <span className="flex items-baseline gap-2">
                        <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">{q.id}</span>
                        <span className="line-clamp-2 min-w-0 flex-1">{q.question || "(question text not saved)"}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1 pl-10">
                        {cols.map((col) => <Chip key={col.id} answer={q.arms[col.id]} prefix={col.id} />)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          {picked && (
            <QuestionCard q={picked} cols={cols} collection={data.collection} own={evaluation.own_questions}
              reference={evaluation.own_questions ? gold.data?.questions.find((g) => g.id === picked.id)?.reference_answer : undefined} />
          )}
        </div>
      )}
    </div>
  )
}

function Chip({ answer, prefix }: { answer: SystemAnswer | undefined; prefix?: string }) {
  const o = outcomeOf(answer)
  return (
    <Badge variant="outline" title={o.hint} className={cn("border-transparent text-foreground", o.tone)}>
      {prefix ? `${prefix}: ` : ""}{o.label}
    </Badge>
  )
}

function ArmCard({ column, total }: { column: Column; total: number }) {
  const arm = column.arm
  const of = (n: number | null | undefined, d: number | null | undefined) => `${n ?? 0} of ${d ?? 0}`
  const rows: [string, string, string][] = !arm?.scored ? [] : arm.format === "numbers" ? [] : [
    ["Answers scored", of(arm.answer_scorable, arm.questions), "Questions with an answer the scorer could read"],
    ["Paper pass", arm.paper_scorable ? of(arm.paper_pass, arm.paper_scorable) : "not recorded", "The system opened every paper the gold answer needs"],
    ["Find (middle value)", arm.retrieval_scorable ? percent(arm.median_find_recall) : "not recorded", "Share of the gold evidence passages that the system was shown, median over questions"],
    ["All evidence found", arm.retrieval_scorable ? of(arm.complete_evidence, arm.retrieval_scorable) : "not recorded", "Questions where the system was shown every needed gold passage"],
    ["Claim coverage (average)", percent(arm.mean_claim_coverage), "Share of the required points that the answer states"],
    ["Caveat coverage (average)", percent(arm.mean_caveat_coverage), "Share of the needed caveats that the answer states"],
    ["Answers that contradict the gold", String(arm.answers_with_contradiction ?? 0), "Answers that say the opposite of a required point or caveat"],
    ["Answers with a listed wrong conclusion", String(arm.answers_with_listed_overclaim ?? 0), "Answers that draw a conclusion the gold lists as not justified"],
  ]
  return (
    <Card size="sm" aria-label={`Summary of ${column.id}`}>
      <CardHeader>
        <CardTitle>{column.id}</CardTitle>
        <CardDescription>{SYSTEMS[column.family] ?? "Another answering system."}</CardDescription>
      </CardHeader>
      <CardContent>
        {!arm ? <p className="text-muted-foreground">Not run yet: no answer files for this collection.</p>
          : !arm.scored ? <p><span className="text-2xl font-semibold tabular-nums">{arm.answers}</span> of {total} answers written. <span className="text-muted-foreground">Not scored yet.</span></p>
          : (
            <>
              <p>
                <span className="text-2xl font-semibold tabular-nums">{arm.format === "numbers" ? arm.right ?? 0 : arm.rubric_complete ?? 0}</span>
                <span className="tabular-nums"> of {arm.questions ?? arm.answers} </span>
                {arm.format === "numbers" ? "answers right" : <span title="Every required point and needed caveat, no contradiction, no listed wrong conclusion">answers complete (rubric complete)</span>}
              </p>
              {rows.length > 0 && (
                <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
                  {rows.map(([label, value, hint]) => (
                    <div key={label} className="contents" title={hint}>
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {arm.report && <p className="mt-3 font-mono text-xs break-all text-muted-foreground" title="The score report this was read from">{arm.report}</p>}
            </>
          )}
      </CardContent>
    </Card>
  )
}

function QuestionCard({ q, cols, collection, own, reference }: {
  q: EvaluatedQuestion
  cols: Column[]
  collection: string
  own: boolean
  reference: string | undefined
}) {
  return (
    <Card size="sm" aria-label={`Answers to ${q.id}`}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs">{q.id}</span>
          {own && <Link to={collectionLink(collection, q.id)} className="ml-auto text-primary hover:underline">Gold and evidence in the papers</Link>}
        </CardDescription>
        <CardTitle className="text-base leading-snug">{q.question || "(question text not saved)"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {reference && (
          <section aria-label="Gold reference answer" className="rounded-md border border-status-warning-fg/40 bg-status-warning/10 p-3">
            <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Gold reference answer (private)</h3>
            <p className="text-sm leading-relaxed">{reference}</p>
          </section>
        )}
        <div className={cn("grid gap-4", grid(cols.length))}>
          {cols.map((col) => <AnswerColumn key={col.id} name={col.id} answer={q.arms[col.id]} ran={!!col.arm} />)}
        </div>
      </CardContent>
    </Card>
  )
}

function AnswerColumn({ name, answer, ran }: { name: string; answer: SystemAnswer | undefined; ran: boolean }) {
  return (
    <section aria-label={`Answer of ${name}`} className="min-w-0 rounded-md border p-3">
      <header className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{name}</h3>
        <Chip answer={answer} />
        {answer?.seconds != null && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{Math.round(answer.seconds)} s</span>}
      </header>
      {!answer ? <p className="text-sm text-muted-foreground">{ran ? "Not run yet for this question." : "Not run yet."}</p> : (
        <div className="space-y-3">
          {answer.answer !== null ? <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{answer.answer}</p>
            : <p className="text-sm text-muted-foreground">No answer.{answer.error ? ` ${answer.error}` : ""}</p>}
          {answer.claims && answer.claims.length > 0 && <ClaimsView claims={answer.claims} />}
          {answer.unresolved && answer.unresolved.length > 0 && (
            <section aria-label="Open questions">
              <h4 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Open questions</h4>
              <ul className="list-disc space-y-0.5 pl-5 text-sm">{answer.unresolved.map((u) => <li key={u}>{u}</li>)}</ul>
            </section>
          )}
          {answer.score ? <ScoreView score={answer.score} /> : answer.answer !== null && <p className="text-xs text-muted-foreground">Not scored yet.</p>}
        </div>
      )}
    </section>
  )
}

function ClaimsView({ claims }: { claims: Claim[] }) {
  return (
    <details className="rounded-md border bg-muted/20 px-2 py-1.5" aria-label="Claims and sources">
      <summary className="cursor-pointer text-xs font-medium tracking-wide text-muted-foreground uppercase">Claims and sources ({claims.length})</summary>
      <ol className="mt-2 space-y-3 text-sm">
        {claims.map((c) => (
          <li key={c.id}>
            <p>{c.type && <Badge variant="outline" className="mr-1.5">{c.type}</Badge>}{c.text}</p>
            {c.cites.map((cite) => (
              <div key={cite.evidence_id} className="mt-1.5 pl-3">
                <p className="font-mono text-xs text-muted-foreground">
                  {cite.paper ?? "?"} · lines {cite.start_line ?? "?"}–{cite.end_line ?? "?"} · chars {cite.start ?? "?"}–{cite.end ?? "?"}
                </p>
                <blockquote className="mt-0.5 rounded-sm bg-muted/60 px-2 py-1 text-xs break-words whitespace-pre-wrap text-muted-foreground">{cite.quote}</blockquote>
              </div>
            ))}
          </li>
        ))}
      </ol>
    </details>
  )
}

function Mark({ ok, label }: { ok: boolean | null | undefined; label: string }) {
  const Icon = ok === true ? CheckIcon : ok === false ? XIcon : MinusIcon
  return (
    <span className="inline-flex shrink-0 items-center">
      <Icon aria-hidden className={cn("size-4", ok === true ? "text-status-good" : ok === false ? "text-status-critical" : "text-muted-foreground")} />
      <span className="sr-only">{label}</span>
    </span>
  )
}

function Metric({ label, hint, ok, children }: { label: string; hint: string; ok?: boolean | null; children: ReactNode }) {
  return (
    <div className="rounded-md bg-muted/50 px-2 py-1.5" title={hint}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-1 text-sm font-medium tabular-nums">
        {ok !== undefined && <Mark ok={ok} label={ok === true ? "yes" : ok === false ? "no" : "not recorded"} />}
        {children}
      </dd>
    </div>
  )
}

const covered = (items: Judged[] | undefined) => `${(items ?? []).filter((i) => i.entailment).length} of ${(items ?? []).length}`

function ScoreView({ score }: { score: Score }) {
  if (score.format === "numbers") {
    return (
      <dl className="grid grid-cols-2 gap-2">
        <Metric label="Answer" hint="Does the answer match the gold value?" ok={score.right ?? null}>{score.right ? "right" : "wrong"}</Metric>
        <Metric label="Cited places (F1)" hint="How well the cited places match the gold places">{percent(score.cited_f1)}</Metric>
      </dl>
    )
  }
  if (!score.scorable) return <p className="text-xs text-muted-foreground">The scorer could not score this question: there was no answer to read.</p>
  const list = (title: string, hint: string, items: Judged[] | undefined, bad: boolean) => (items ?? []).length > 0 && (
    <section>
      <h4 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase" title={hint}>{title}</h4>
      <ul className="space-y-1 text-sm">
        {(items ?? []).map((i) => (
          <li key={i.text} className="flex items-start gap-1.5">
            <span className="mt-0.5">
              {bad ? <Mark ok={!i.entailment} label={i.entailment ? "the answer claims this" : "not claimed"} />
                : <Mark ok={i.entailment} label={i.entailment ? "covered" : "not covered"} />}
            </span>
            <span className="min-w-0">{i.text}
              {!bad && i.contradiction && <Badge variant="destructive" className="ml-1.5">contradicted</Badge>}
              {bad && i.entailment && <Badge variant="destructive" className="ml-1.5">claimed</Badge>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Scorer results">
        <Metric label="Paper pass" hint="The system opened every paper the gold answer needs" ok={score.paper_pass ?? null}>
          {score.paper_pass === true ? "yes" : score.paper_pass === false ? "no" : "not recorded"}
        </Metric>
        <Metric label="Find" hint={score.find_note ?? "Share of the gold evidence passages that the system was shown"}>
          {score.find_recall === null || score.find_recall === undefined ? "not recorded" : percent(score.find_recall)}
        </Metric>
        <Metric label="Claim coverage" hint="Required points of the gold that the answer states">{covered(score.claims)}</Metric>
        <Metric label="Caveat coverage" hint="Needed caveats of the gold that the answer states">{covered(score.caveats)}</Metric>
        <Metric label="Rubric complete" hint="Every required point and needed caveat, no contradiction, no listed wrong conclusion" ok={score.rubric_complete ?? null}>
          {score.rubric_complete ? "yes" : "no"}
        </Metric>
        {(score.unneeded_papers ?? []).length > 0 && (
          <Metric label="Extra papers opened" hint="Papers the system opened that the gold answer does not need">{(score.unneeded_papers ?? []).join(", ")}</Metric>
        )}
      </dl>
      {list("Required points", "Claim coverage: does the answer state each required point of the gold?", score.claims, false)}
      {list("Needed caveats", "Caveat coverage: does the answer state each needed caveat of the gold?", score.caveats, false)}
      {list("Must not claim", "Conclusions the gold lists as not justified by the papers", score.overclaims, true)}
    </div>
  )
}
