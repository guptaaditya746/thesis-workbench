/**
 * One collection: its papers as pages, its questions, and for the picked question the private gold (reference
 * answer, required points, needed caveats, conclusions an answer must not draw). The gold's evidence passages are
 * highlighted in the paper text from the ledger's character offsets; a click on an evidence chip opens the paper
 * at that passage. `?q=` is the question, `?paper=` the paper tab, `?e=` the evidence passage.
 *
 * A collection that is still being made, or that failed, shows whatever exists so far.
 */
import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, BarChart3Icon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import { evaluationLink, getCollection, getGold, type Evidence, type GoldItem, type GoldQuestion } from "@/api/kgbench"
import { PrivateNote, StatusBadge } from "@/components/kgbench/status"
import { PageHeader } from "@/components/layout/PageHeader"
import type { MarkKind } from "@/components/paper/kinds"
import type { PaperMark } from "@/components/paper/marks"
import { MarkLegend, PaperText } from "@/components/paper/PaperText"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { jsOffset } from "@/lib/offsets"
import { cn } from "@/lib/utils"

type Role = "required" | "caveat" | "context"

/** Required points are a fill, caveats and context an underline: one passage can be evidence for several. */
const KINDS: Record<Role, MarkKind> = {
  required: { label: "gold evidence for a required point", className: "bg-status-warning/45" },
  caveat: { label: "gold evidence for a needed caveat", className: "underline decoration-chart-1 decoration-[3px] underline-offset-[5px]" },
  context: { label: "gold evidence for extra context", className: "underline decoration-status-neutral decoration-dotted decoration-2 underline-offset-[5px]" },
}

const words = (s: string) => s.replaceAll("_", " ")
/** PaperA -> Paper A */
const paperName = (id: string) => id.replace(/^Paper(?=[A-Z0-9])/, "Paper ")

function roles(gold: GoldQuestion | undefined): [Role, GoldItem[]][] {
  return gold ? [["required", gold.required_propositions], ["caveat", gold.essential_qualifications], ["context", gold.optional_context]] : []
}

export default function CollectionPage() {
  const { run = "" } = useParams()
  const [params, setParams] = useSearchParams()
  const [showGold, setShowGold] = useState(true)
  const query = useQuery({
    queryKey: ["kgbench", "collection", run],
    queryFn: ({ signal }) => getCollection(run, signal),
    refetchInterval: (q) => (q.state.data?.status === "in_progress" ? 20_000 : false),
  })
  const c = query.data
  const gold = useQuery({ queryKey: ["kgbench", "gold", run], queryFn: ({ signal }) => getGold(run, signal), enabled: !!c?.has_gold })

  const picked = c?.questions.find((q) => q.id === params.get("q")) ?? c?.questions[0]
  const key = gold.data?.questions.find((g) => g.id === picked?.id)
  /** every evidence passage of the picked question, with what it is evidence for */
  const cited = useMemo(() => {
    const out: { role: Role; evidence: Evidence }[] = []
    for (const [role, items] of roles(key)) {
      for (const id of new Set(items.flatMap((i) => i.evidence_sets.flat()))) {
        const evidence = gold.data?.evidence[id]
        if (evidence) out.push({ role, evidence })
      }
    }
    return out
  }, [key, gold.data])
  const wanted = params.get("paper")
  const paper = c?.papers.find((p) => p.id === wanted)
    ?? c?.papers.find((p) => cited.some((x) => x.role !== "context" && x.evidence.paper === p.id))
    ?? c?.papers[0]
  const marks = useMemo<PaperMark[]>(() => {
    if (!paper || !showGold) return []
    const js = jsOffset(paper.text)
    return cited.filter((x) => x.evidence.ok && x.evidence.paper === paper.id)
      .map((x) => ({ start: js(x.evidence.start), end: js(x.evidence.end), kind: x.role, id: x.evidence.id }))
  }, [paper, cited, showGold])

  const put = (values: Record<string, string | null>) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(values)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    return next
  }, { replace: true })
  const open = (id: string) => {
    const e = gold.data?.evidence[id]
    if (e) put({ paper: e.paper, e: id })
  }

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
      <Link to="/collections"><ArrowLeftIcon data-icon="inline-start" />All collections</Link>
    </Button>
  )
  if (query.isError) return <div className="mx-auto max-w-3xl space-y-3">{back}<ErrorState error={query.error} onRetry={() => void query.refetch()} /></div>
  if (!c) return <div className="mx-auto max-w-3xl space-y-3">{back}<TableSkeleton rows={12} columns={1} /></div>

  /** the passages that can be marked in a paper (not the ones whose text moved) */
  const count = (id: string) => new Set(cited.filter((x) => x.evidence.ok && x.evidence.paper === id && x.role !== "context").map((x) => x.evidence.id)).size
  return (
    <div className="mx-auto max-w-[1500px]">
      {back}
      <PageHeader title={<span className="font-mono text-lg break-all">{c.id}</span>} docTitle={`Collection ${c.id}`}
        actions={<Button asChild variant="outline" size="sm"><Link to={evaluationLink(c.id)}><BarChart3Icon data-icon="inline-start" />Evaluation</Link></Button>}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <StatusBadge status={c.status} stage={c.stage} failedStage={c.failed_stage} />
          <span>{c.papers.length} {c.papers.length === 1 ? "paper" : "papers"}</span>
          <span>{c.questions.length} {c.questions.length === 1 ? "question" : "questions"}</span>
          {c.model && <span>written by {c.model}</span>}
        </div>
        {c.idea && <p className="max-w-[100ch] pt-1 text-sm"><span className="text-muted-foreground">Idea: </span>{c.idea}</p>}
      </PageHeader>
      {c.error && (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>The generator stopped{c.failed_stage ? ` at step "${c.failed_stage}"` : ""}</AlertTitle>
          <AlertDescription><p className="break-words">{c.error}</p></AlertDescription>
        </Alert>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Card size="sm">
          {c.papers.length === 0 ? (
            <CardContent>
              <EmptyState title={c.status === "in_progress" ? "No papers yet" : "No papers"} description={c.status === "in_progress"
                ? "The generator has not written the papers yet. This page reloads by itself."
                : c.status === "failed" ? "The generator stopped before it wrote any paper." : "This collection has no paper files."} />
            </CardContent>
          ) : paper && (
            <>
              <CardHeader className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Tabs value={paper.id} onValueChange={(v) => put({ paper: v, e: null })}>
                  <TabsList aria-label="Paper">
                    {c.papers.map((p) => (
                      <TabsTrigger key={p.id} value={p.id} title={p.title}>
                        {paperName(p.id)}
                        {key && count(p.id) > 0 && <span className="text-xs text-muted-foreground tabular-nums" title="Gold evidence passages of the picked question in this paper">{count(p.id)}</span>}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
                {key && (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={showGold} onCheckedChange={(v) => setShowGold(v === true)} />
                    Highlight the gold evidence of {picked?.id}
                  </label>
                )}
                {key && showGold && <MarkLegend kinds={KINDS} sample="text" show={(["required", "caveat", "context"] as Role[]).filter((r) => marks.some((m) => m.kind === r))} />}
              </CardHeader>
              <CardContent>
                <article aria-label={`${paperName(paper.id)}: ${paper.title}`}>
                  <PaperText text={paper.text} marks={marks} kinds={KINDS} activeId={params.get("e")} followActive
                    onMarkClick={(id) => put({ e: id })} className="mx-auto max-w-[85ch] text-[15px] leading-relaxed" />
                </article>
              </CardContent>
            </>
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-16 xl:max-h-[calc(100svh-5rem)]">
          <Card size="sm" className="min-h-0 shrink-0 xl:max-h-[34svh]">
            <CardHeader>
              <CardTitle>Questions</CardTitle>
              <CardDescription>{c.questions.length === 0
                ? (c.status === "in_progress" ? "Not written yet." : "This collection has no questions.")
                : "This is all an answering system gets: the question and the three papers."}</CardDescription>
            </CardHeader>
            {c.questions.length > 0 && (
              <CardContent className="min-h-0 overflow-y-auto">
                <ul className="divide-y text-sm" aria-label="Questions">
                  {c.questions.map((q) => {
                    const category = gold.data?.questions.find((g) => g.id === q.id)?.category
                    return (
                      <li key={q.id}>
                        <button type="button" aria-current={q.id === picked?.id || undefined} onClick={() => put({ q: q.id, paper: null, e: null })}
                          className={cn("flex w-full items-baseline gap-2 rounded-sm px-1.5 py-1.5 text-left hover:bg-muted", q.id === picked?.id && "bg-muted")}>
                          <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">{q.id}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block">{q.question}</span>
                            {category && <span className="block text-xs text-muted-foreground">{words(category)}</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </CardContent>
            )}
          </Card>

          {picked && (
            <Card size="sm" className="min-h-0" aria-label={`Gold of ${picked.id}`}>
              <CardHeader>
                <CardDescription className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs">{picked.id}</span>
                  {key?.category && <Badge variant="secondary">{words(key.category)}</Badge>}
                  <Link to={evaluationLink(c.id, picked.id)} className="ml-auto text-primary hover:underline">How the systems answered</Link>
                </CardDescription>
                <CardTitle className="text-base leading-snug">{picked.question}</CardTitle>
              </CardHeader>
              <CardContent className="min-h-0 space-y-4 overflow-y-auto">
                {!c.has_gold ? <p className="text-sm text-muted-foreground">No gold yet for this collection{c.status === "in_progress" ? ": the generator is still working" : ""}.</p>
                  : gold.isError ? <ErrorState error={gold.error} onRetry={() => void gold.refetch()} title="Could not load the gold" />
                  : !gold.data ? <TableSkeleton rows={4} columns={1} />
                  : !key ? <p className="text-sm text-muted-foreground">The gold file has no entry for this question.</p>
                  : <GoldView gold={key} evidence={gold.data.evidence} active={params.get("e")} onOpen={open} />}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function GoldView({ gold, evidence, active, onOpen }: {
  gold: GoldQuestion
  evidence: Record<string, Evidence>
  active: string | null
  onOpen: (id: string) => void
}) {
  const section = "mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
  const items = (list: GoldItem[]) => (
    <ul className="space-y-2 text-sm">
      {list.map((item, i) => (
        <li key={item.id ?? i} className="rounded-md border p-2">
          <p>{item.text}</p>
          <EvidenceSets sets={item.evidence_sets} evidence={evidence} active={active} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <PrivateNote />
      <section>
        <h3 className={section}>Reference answer</h3>
        <p className="text-sm leading-relaxed">{gold.reference_answer || "None written."}</p>
        {gold.verdict && <p className="mt-1 text-sm"><span className="text-muted-foreground">Verdict: </span>{words(gold.verdict)}</p>}
      </section>
      <section aria-label="Required points">
        <h3 className={section} title="Required propositions: a complete answer states each of these">Required points ({gold.required_propositions.length})</h3>
        {gold.required_propositions.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : items(gold.required_propositions)}
      </section>
      <section aria-label="Needed caveats">
        <h3 className={section} title="Essential qualifications: leaving one out makes the answer misleading">Needed caveats ({gold.essential_qualifications.length})</h3>
        {gold.essential_qualifications.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : items(gold.essential_qualifications)}
      </section>
      {gold.unjustified_conclusions.length > 0 && (
        <section aria-label="Conclusions an answer must not draw">
          <h3 className={section} title="Unjustified conclusions: the papers do not support these">An answer must not claim ({gold.unjustified_conclusions.length})</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">{gold.unjustified_conclusions.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      )}
      {gold.optional_context.length > 0 && (
        <details>
          <summary className={cn(section, "cursor-pointer")}>Extra context, not required ({gold.optional_context.length})</summary>
          <div className="pt-1">{items(gold.optional_context)}</div>
        </details>
      )}
      {gold.flags.length > 0 && <p className="text-xs text-muted-foreground">Notes from the generator's checks: {gold.flags.map(words).join(", ")}.</p>}
    </>
  )
}

/** The evidence of one gold item: groups joined by "or"; inside a group every passage is needed together. */
function EvidenceSets({ sets, evidence, active, onOpen }: {
  sets: string[][]
  evidence: Record<string, Evidence>
  active: string | null
  onOpen: (id: string) => void
}) {
  if (sets.length === 0) return <p className="mt-1 text-xs text-muted-foreground">No evidence listed.</p>
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      <span className="text-muted-foreground">Evidence:</span>
      {sets.map((group, g) => (
        <span key={g} className="inline-flex flex-wrap items-center gap-1">
          {g > 0 && <span className="px-0.5 text-muted-foreground">or</span>}
          {group.map((id, i) => {
            const e = evidence[id]
            return (
              <span key={id} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-muted-foreground" title="Both passages are needed together">+</span>}
                <button type="button" disabled={!e?.ok} onClick={() => onOpen(id)} aria-label={`Show evidence ${id}${e ? ` in ${paperName(e.paper)}` : ""}`}
                  aria-current={active === id || undefined}
                  title={!e ? "This evidence id is not in the ledger" : !e.ok ? `The paper text changed after the gold was written, so this passage cannot be marked: ${e.quote}` : e.quote}
                  className={cn("rounded-full border px-2 py-0.5 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60",
                    active === id && "border-foreground/60 bg-muted")}>
                  {e ? `${paperName(e.paper)}${e.section ? ` · ${e.section}` : ""}` : id}
                </button>
              </span>
            )
          })}
        </span>
      ))}
    </div>
  )
}
