/**
 * Questions: the question sets of a corpus with their answer keys (gold). Code derives every key from the fact
 * table; a person or a model only wrote the question. Pick a question to see its type, its answer and the facts
 * that decide it, each with a link to the place in the paper.
 */
import { useQuery } from "@tanstack/react-query"
import { ExternalLinkIcon, SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"

import { listQuestions, listQuestionSets, paperLink, type GoldFact, type Question } from "@/api/library"
import { CorpusPicker } from "@/components/CorpusPicker"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCorpus } from "@/hooks/use-corpus"
import { cn } from "@/lib/utils"

const ROLE: Record<GoldFact["role"], { label: string; hint: string }> = {
  answer: { label: "answer", hint: "This number is (part of) the answer" },
  alternative: { label: "also answers", hint: "Another place in the papers that gives the same answer" },
  pool: { label: "compared", hint: "The answer key compares this number with the others" },
  near: { label: "near miss", hint: "Close to what is asked, but not it" },
}

/** The answer key in a few words, for the table. */
function answerText(q: Pick<Question, "answer" | "kind" | "reason">): string {
  if (q.answer === null || q.answer === undefined) return q.kind === "abstain" ? "not reported" : "-"
  return Array.isArray(q.answer) ? q.answer.join(", ") : String(q.answer)
}

const settingText = (s: Record<string, unknown>) => Object.entries(s).map(([k, v]) => `${k}: ${String(v)}`).join(", ")

export default function QuestionsPage() {
  const { query: corpora, corpus, corpora: all, pick } = useCorpus()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState("")
  const [type, setType] = useState("")
  const sets = useQuery({
    queryKey: ["library", corpus?.id, "question-sets"],
    queryFn: ({ signal }) => listQuestionSets(corpus!.id, signal),
    enabled: !!corpus,
  })
  const wanted = params.get("set")
  const set = sets.data?.find((s) => s.set === wanted) ?? sets.data?.find((s) => s.set === "test") ?? sets.data?.[0]
  const questions = useQuery({
    queryKey: ["library", corpus?.id, "questions", set?.set],
    queryFn: ({ signal }) => listQuestions(corpus!.id, set!.set, signal),
    enabled: !!corpus && !!set,
  })
  const put = (key: string, value: string, drop: string[] = []) => setParams((p) => {
    const next = new URLSearchParams(p)
    next.set(key, value)
    drop.forEach((k) => next.delete(k))
    return next
  }, { replace: true })

  const shown = useMemo(() => {
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (questions.data ?? []).filter((q) => (!type || q.type === type)
      && words.every((w) => `${q.qid} ${q.question} ${q.family} ${answerText(q)}`.toLowerCase().includes(w)))
  }, [questions.data, text, type])
  const picked = questions.data?.find((q) => q.qid === params.get("q")) ?? shown[0]

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHeader title="Questions" description="Answer keys are computed by code from the planted numbers. They are never shown to an answering system."
        actions={<CorpusPicker value={corpus?.id ?? ""} corpora={all} onChange={pick} />} />
      {corpora.isError ? <ErrorState error={corpora.error} onRetry={() => void corpora.refetch()} />
        : corpora.isSuccess && !corpus ? (
          <EmptyState title="No corpus found" description="The older corpus is not on this disk (nothing under data/dataset/). The questions of the current collections are on the Collections page.">
            <Link to="/collections" className="text-sm text-primary hover:underline">Open Collections</Link>
          </EmptyState>
        )
        : sets.isError ? <ErrorState error={sets.error} onRetry={() => void sets.refetch()} />
        : !sets.data ? <TableSkeleton />
        : !set ? <EmptyState title="No question sets yet" description={`Nothing under data/seed/${corpus?.id ?? ""}/questions/.`} />
        : (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_30rem]">
            <Card size="sm">
              <CardHeader className="flex flex-wrap items-center gap-2">
                <Tabs value={set.set} onValueChange={(v) => put("set", v, ["q"])}>
                  <TabsList aria-label="Question set">
                    {sets.data.map((s) => (
                      <TabsTrigger key={s.set} value={s.set}>{s.set}<span className="text-xs text-muted-foreground tabular-nums">{s.questions}</span></TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                <div className="relative min-w-48 flex-1">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input className="h-8 pl-8" type="search" placeholder="Filter questions" aria-label="Filter questions"
                    value={text} onChange={(e) => setText(e.target.value)} />
                </div>
                <NativeSelect size="sm" aria-label="Question type" value={type} onChange={(e) => setType(e.target.value)}>
                  <NativeSelectOption value="">All types</NativeSelectOption>
                  {Object.entries(set.types).sort().map(([t, n]) => <NativeSelectOption key={t} value={t}>{t} ({n})</NativeSelectOption>)}
                </NativeSelect>
              </CardHeader>
              <CardContent>
                {questions.isError ? <ErrorState error={questions.error} onRetry={() => void questions.refetch()} />
                  : !questions.data ? <TableSkeleton rows={10} />
                  : shown.length === 0 ? <EmptyState title="No question matches" />
                  : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-14">Id</TableHead>
                          <TableHead className="w-24">Type</TableHead>
                          <TableHead>Question</TableHead>
                          <TableHead className="w-48">Answer key</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {shown.map((q) => (
                          <TableRow key={q.qid} data-state={picked?.qid === q.qid ? "selected" : undefined} className="cursor-pointer"
                            onClick={() => put("q", q.qid)}>
                            <TableCell className="align-top font-mono text-xs text-muted-foreground">{q.qid}</TableCell>
                            <TableCell className="align-top"><Badge variant="secondary">{q.type}</Badge></TableCell>
                            <TableCell className="max-w-0 align-top whitespace-normal">
                              <button type="button" className="text-left hover:underline" aria-current={picked?.qid === q.qid || undefined}
                                onClick={(e) => { e.stopPropagation(); put("q", q.qid) }}>{q.question}</button>
                            </TableCell>
                            <TableCell className={cn("max-w-0 truncate align-top font-medium", q.answer === null && "font-normal text-muted-foreground")}
                              title={answerText(q)}>{answerText(q)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
              </CardContent>
            </Card>
            {picked && corpus && <GoldCard corpus={corpus.id} q={picked} />}
          </div>
        )}
    </div>
  )
}

function GoldCard({ corpus, q }: { corpus: string; q: Question }) {
  const list = Array.isArray(q.answer) ? q.answer : null
  return (
    <Card size="sm" className="xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)]" aria-label={`Answer key of ${q.qid}`}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs">{q.qid}</span>
          <Badge variant="secondary">{q.type}</Badge>
          <Badge variant="outline">{q.family}</Badge>
        </CardDescription>
        <CardTitle className="text-base leading-snug">{q.question}</CardTitle>
      </CardHeader>
      <CardContent className="min-h-0 space-y-4 overflow-y-auto">
        <section>
          <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Answer key</h3>
          {q.answer === null || q.answer === undefined ? (
            <p><span className="font-semibold">Not reported.</span> The right answer is to say that the papers do not give this
              {q.reason ? ` (${q.reason.replaceAll("_", " ")})` : ""}.</p>
          ) : list ? (
            <ul className="flex flex-wrap gap-1.5">{list.map((a) => <li key={a}><Badge>{a}</Badge></li>)}</ul>
          ) : (
            <p className="text-2xl font-semibold tabular-nums">{String(q.answer)}
              {q.value && q.value !== q.answer && <span className="ml-2 text-sm font-normal text-muted-foreground">value {q.value}</span>}</p>
          )}
          {q.user_answer !== undefined && q.user_answer !== null && (
            <p className="mt-1 text-sm text-muted-foreground">
              Asked for in a New papers form: {Array.isArray(q.user_answer) ? q.user_answer.join(", ") : q.user_answer}
              {q.matches === true ? " (the written papers give it)" : q.matches === false ? " (the written papers differ)" : ""}
            </p>
          )}
          {q.values && q.steps && q.values.length === q.steps.length && (
            <p className="mt-1 text-sm text-muted-foreground tabular-nums">
              {q.steps.map((s, i) => `${s}: ${q.values![i]}`).join("  →  ")}
            </p>
          )}
        </section>
        {q.tests && (
          <section>
            <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">What it tests</h3>
            <p className="text-sm">{q.tests}</p>
          </section>
        )}
        <section>
          <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Facts that decide it ({q.facts.length})</h3>
          {q.facts.length === 0 ? <p className="text-sm text-muted-foreground">No number in the papers answers this question.</p> : (
            <ul className="divide-y text-sm">
              {q.facts.map((f) => (
                <li key={f.id} className="flex items-start gap-2 py-2">
                  <Badge variant={f.role === "answer" ? "default" : "outline"} title={ROLE[f.role].hint} className="mt-0.5 w-24">{ROLE[f.role].label}</Badge>
                  <div className="min-w-0 flex-1">
                    <div><span className="font-semibold tabular-nums">{f.shown}</span> <span>{f.about}{f.measure ? ` · ${f.measure}` : ""}</span></div>
                    <div className="text-xs break-words text-muted-foreground">{[f.on, settingText(f.setting)].filter(Boolean).join(" · ")}</div>
                  </div>
                  {f.spans.length > 0 ? (
                    <Link to={paperLink(corpus, f.paper, { fact: f.id })} className="inline-flex shrink-0 items-center gap-1 text-primary hover:underline"
                      aria-label={`Open ${f.id} in paper ${f.paper}`}>
                      {f.paper}<ExternalLinkIcon className="size-3.5" aria-hidden />
                    </Link>
                  ) : <span className="shrink-0 text-xs text-muted-foreground" title="Only drawn in a figure">{f.paper}, figure only</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        {q.derived_by && <p className="text-xs text-muted-foreground">Key derived by {q.derived_by}.</p>}
      </CardContent>
    </Card>
  )
}
