/**
 * One paper: the Markdown as a page (tables too) with the planted numbers highlighted, and the list of those
 * numbers beside it. `?fact=F12` selects a planted number; `?at=120-125` marks a span of the text (Python offsets),
 * which is how the Ask page points at the evidence an answer cites.
 */
import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, QuoteIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import { getPaper, type Fact } from "@/api/library"
import { PageHeader } from "@/components/layout/PageHeader"
import { MarkLegend, PaperText } from "@/components/paper/PaperText"
import type { PaperMark } from "@/components/paper/marks"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { jsOffset } from "@/lib/offsets"
import { cn } from "@/lib/utils"

const TARGET = "cited-span"

function parseAt(value: string | null): [number, number] | null {
  const m = /^(\d+)-(\d+)$/.exec(value ?? "")
  return m && Number(m[1]) < Number(m[2]) ? [Number(m[1]), Number(m[2])] : null
}

const settingText = (s: Record<string, unknown>) => Object.entries(s).map(([k, v]) => `${k}: ${String(v)}`).join(", ")

export default function PaperPage() {
  const { corpus = "", paper: paperId = "" } = useParams()
  const [params, setParams] = useSearchParams()
  const [showFacts, setShowFacts] = useState(true)
  const [filter, setFilter] = useState("")
  const query = useQuery({ queryKey: ["library", corpus, "paper", paperId], queryFn: ({ signal }) => getPaper(corpus, paperId, signal) })
  const paper = query.data
  const at = parseAt(params.get("at"))
  const [atStart, atEnd] = at ?? [-1, -1]
  const factId = params.get("fact")

  const marks = useMemo<PaperMark[]>(() => {
    if (!paper) return []
    const js = jsOffset(paper.text)
    const out: PaperMark[] = showFacts
      ? paper.facts.flatMap((f) => f.spans.map(([a, b]) => ({ start: js(a), end: js(b), kind: "fact", id: f.id })))
      : []
    if (atStart >= 0) out.push({ start: js(atStart), end: js(atEnd), kind: "cited", id: TARGET })
    return out
  }, [paper, showFacts, atStart, atEnd])

  const select = (id: string) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (id === TARGET) next.delete("fact")
    else next.set("fact", id)
    return next
  }, { replace: true })

  const facts = useMemo(() => {
    const words = filter.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (paper?.facts ?? []).filter((f) => words.every((w) =>
      `${f.id} ${f.about} ${f.measure} ${f.on} ${f.shown} ${f.table}`.toLowerCase().includes(w)))
  }, [paper, filter])

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
      <Link to={`/papers?corpus=${encodeURIComponent(corpus)}`}><ArrowLeftIcon data-icon="inline-start" />Papers in {corpus}</Link>
    </Button>
  )
  if (query.isError) return <div className="mx-auto max-w-3xl space-y-3">{back}<ErrorState error={query.error} onRetry={() => void query.refetch()} /></div>
  if (!paper) return <div className="mx-auto max-w-3xl space-y-3">{back}<TableSkeleton rows={12} columns={1} /></div>

  const active = factId ?? (at ? TARGET : null)
  const picked = factId ? paper.facts.find((f) => f.id === factId) : undefined
  return (
    <div className="mx-auto max-w-[1500px]">
      {back}
      <PageHeader title={paper.title} docTitle={`${paper.id} ${paper.title}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <Badge variant="outline" className="font-mono">{paper.id}</Badge>
          {paper.type && <Badge variant="secondary">{paper.type}</Badge>}
          {paper.venue && <span>{paper.venue}</span>}
          {paper.year && <span className="tabular-nums">{paper.year}</span>}
          {paper.authors.length > 0 && <span className="truncate">{paper.authors.join(", ")}</span>}
        </div>
      </PageHeader>
      {at && (
        <Alert className="mb-4" role="note">
          <QuoteIcon />
          <AlertTitle>Cited passage{params.get("label") ? ` ${params.get("label")}` : ""}</AlertTitle>
          <AlertDescription>The underlined text is what the agent's answer points at (characters {at[0]} to {at[1]}).</AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          <CardContent>
            <article aria-label={`Paper ${paper.id}`}>
              <PaperText text={paper.text} marks={marks} activeId={active} followActive onMarkClick={select}
                className="mx-auto max-w-[85ch] text-[15px] leading-relaxed" />
            </article>
          </CardContent>
        </Card>
        <Card size="sm" className="xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)]">
          <CardHeader>
            <CardTitle>Planted numbers</CardTitle>
            <CardDescription>
              {paper.facts.length === 0 ? "No fact table for this paper."
                : `${paper.facts.length} numbers made by code. Click one to find it in the paper.`}
            </CardDescription>
            {paper.facts.length > 0 && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={showFacts} onCheckedChange={(v) => setShowFacts(v === true)} />
                  Highlight them in the text
                </label>
                <MarkLegend show={at ? ["fact", "cited"] : ["fact"]} />
                <Input className="h-8" type="search" placeholder="Filter numbers" aria-label="Filter planted numbers"
                  value={filter} onChange={(e) => setFilter(e.target.value)} />
              </div>
            )}
          </CardHeader>
          {paper.facts.length > 0 && (
            <CardContent className="min-h-0 overflow-y-auto">
              {picked && <FactDetail fact={picked} />}
              {facts.length === 0 ? <EmptyState className="p-4" title="No number matches" />
                : (
                  <ul className="divide-y text-sm" aria-label="Planted numbers">
                    {facts.map((f) => (
                      <li key={f.id}>
                        <button type="button" onClick={() => select(f.id)} aria-current={f.id === factId || undefined}
                          disabled={f.spans.length === 0} title={f.spans.length === 0 ? "Only drawn in a figure: not printed in the text" : undefined}
                          className={cn("flex w-full items-baseline gap-2 rounded-sm px-1.5 py-1.5 text-left hover:bg-muted disabled:opacity-60",
                            f.id === factId && "bg-muted")}>
                          <span className="w-20 shrink-0 truncate font-medium tabular-nums" title={f.shown}>{f.shown}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{f.about}{f.measure ? ` · ${f.measure}` : ""}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {[f.on, settingText(f.setting)].filter(Boolean).join(" · ") || f.kind}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">{f.id}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  )
}

function FactDetail({ fact }: { fact: Fact }) {
  const rows: [string, string][] = [["About", fact.about], ["Measure", fact.measure], ["On", fact.on],
    ["Setting", settingText(fact.setting)], ["Kind", fact.kind], ["Table", fact.table], ["Exact value", fact.value]]
  return (
    <div className="mb-3 rounded-md border bg-muted/40 p-3 text-sm" aria-label={`Number ${fact.id}`}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-lg font-semibold tabular-nums">{fact.shown}</span>
        <span className="font-mono text-xs text-muted-foreground">{fact.id}</span>
      </div>
      <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-0.5">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
