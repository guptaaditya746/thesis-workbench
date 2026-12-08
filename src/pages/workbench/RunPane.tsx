/**
 * Workbench pane: one run (S4). Read-only over runs/evqa/<run_id>/ (evqa/contracts.py). Left: the runs of the chosen
 * domain (benchmark runs by system, then the rest; runList.ts) and the run's questions, each with its mark
 * (right, partly right, wrong). Right: the seven steps for the chosen question, top to bottom: question and
 * intent card (GET /api/evqa/ask/questions/{domain}), Spec, Find, Extract, Answer, events, and the score if eval.json
 * exists. A missing file shows as "not written yet", so a half-written run still opens. Clicking a quote, a passage
 * or a cited paper opens the paper (GET /api/evqa/papers/{domain}/{paper}) with the place marked.
 * A baseline run (PaperQA2, long context; evqa/baselines) has no Spec, Extract or structured Answer: its steps are the
 * question, what it read (find.jsonl), its answer text with citations, and the claims read from that text.
 */
import { type ReactNode, useState } from "react"

import { useAskQuestions } from "@/api/evqaAsk"
import { type Answer, type FindHit, type Passage, type Row, type RunDetail, type RunEvent, type RunItem, type Spec,
  type TextAnswer, type TextClaims, isBaseline, isBroken, ok, useRun, useRuns } from "@/api/evqaRuns"
import { CardsSkeleton, ErrorState } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

import { FactTable, QuestionScores, TargetTable } from "./EvalPane"
import { PaperDrawer, type PaperSpan } from "./PaperDrawer"
import { MARK_CLASS, MARK_WORD, type Mark, SYSTEMS, defaultRun, groupRuns, markOf, percent, runTitle } from "./runList"

type Open = (s: PaperSpan) => void
const unitName = (u: string | undefined) => (u ? (u.split(/[#/]/).pop() ?? u) : "")
const SCREEN: Record<string, string> = {
  yes: "border-emerald-600/50 text-emerald-800 dark:text-emerald-300",
  no: "border-red-600/50 text-red-800 dark:text-red-300",
  unsure: "border-amber-600/50 text-amber-800 dark:text-amber-300",
}

function Step({ n, title, status, children }: { n: number; title: string; status?: ReactNode; children: ReactNode }) {
  return (
    <details open className="group rounded-md border" aria-label={`Step ${n}: ${title}`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{n}</span>
        <h3 className="font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">{status}</span>
      </summary>
      <div className="space-y-3 border-t p-3">{children}</div>
    </details>
  )
}

const Missing = ({ file, broken }: { file: string; broken?: string | null }) => (
  <p className={cn("text-sm", broken ? "text-destructive" : "text-muted-foreground")}>
    {broken ? `${file} could not be read: ${broken}` : `${file} is not written yet.`}
  </p>
)

function Table({ head, label, children }: { head: string[]; label: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table aria-label={label} className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

// ---------------------------------------------------------------- 1 question
/** The question text and its intent card, as the pipeline sees them (the Ask pane's question list of the domain). */
function QuestionStep({ domain, qid, spec }: { domain: string; qid: string; spec: Spec | null }) {
  const all = useAskQuestions(domain)
  const q = all.data?.find((x) => x.qid === qid)
  const card = q?.intent_card.filter((e) => e.answer) ?? []
  return (
    <Step n={1} title="Question and intent card">
      <p className="text-lg font-medium">{q?.question ?? spec?.question ?? qid}</p>
      {all.isPending && <CardsSkeleton count={1} />}
      {!all.isPending && card.length === 0 && <p className="text-sm text-muted-foreground">No intent card found for {qid}.</p>}
      {card.length > 0 && (
        <dl className="grid gap-2 sm:grid-cols-[minmax(0,200px)_1fr]">
          {card.map((e) => (
            <div key={e.point} className="contents">
              <dt className="text-sm font-medium">{e.point}</dt>
              <dd className="text-sm">{e.answer}</dd>
            </div>
          ))}
        </dl>
      )}
    </Step>
  )
}

// ---------------------------------------------------------------- 2 spec
export function NameLine({ role, n }: { role: string; n: { label: string; synonyms?: string[]; definition?: string; known?: boolean } }) {
  return (
    <li>
      <span className="text-muted-foreground">{role}:</span> <b>{n.label}</b>{" "}
      {n.known === false && <Badge variant="outline" className="border-amber-600/60">not known</Badge>}
      {(n.synonyms?.length ?? 0) > 0 && <span className="text-muted-foreground"> · also: {n.synonyms!.join(", ")}</span>}
      {n.definition && <div className="text-xs text-muted-foreground">{n.definition}</div>}
    </li>
  )
}

function SpecStep({ spec, broken }: { spec: Spec | null; broken: string | null }) {
  return (
    <Step n={2} title="Spec: what exactly is asked" status={spec ? `${spec.type}${spec.locked ? ", locked" : ""}` : "missing"}>
      {!spec ? <Missing file="spec.json" broken={broken} /> : <>
        <ul className="space-y-1 text-sm">
          {spec.subjects.map((s) => <NameLine key={s.label} role={spec.type === "best" ? "option" : "subject"} n={s} />)}
          {spec.comparator && <NameLine role="compared with" n={spec.comparator} />}
          <NameLine role="measure" n={spec.measure} />
        </ul>
        {Object.keys(spec.fixed ?? {}).length > 0 && (
          <p className="text-sm"><span className="text-muted-foreground">Fixed by the question:</span>{" "}
            {Object.entries(spec.fixed!).map(([k, v]) => <Badge key={k} variant="secondary" className="mr-1">{k}: {v}</Badge>)}</p>
        )}
        {(spec.open_points?.length ?? 0) > 0 && (
          <Table label="Open points" head={["point", "asked", "choice", "from"]}>
            {spec.open_points!.map((p) => (
              <tr key={p.id} className="border-t align-top">
                <td className="px-2 py-1 font-mono text-xs">{p.id}</td>
                <td className="px-2 py-1">{p.question}</td>
                <td className="px-2 py-1">{p.choice.trim().toLowerCase() === "all" ? <Badge>all</Badge> : p.choice}</td>
                <td className="px-2 py-1 text-xs text-muted-foreground">{p.source}</td>
              </tr>
            ))}
          </Table>
        )}
        <p className="text-sm"><span className="text-muted-foreground">Answer columns:</span>{" "}
          {spec.columns?.length ? spec.columns.join(", ") : "none (one value)"}
          {spec.type === "best" && <> · best by {spec.best_by ?? "?"}, {spec.higher_is_better === null || spec.higher_is_better === undefined
            ? "direction unknown" : spec.higher_is_better ? "higher is better" : "lower is better"}</>}
        </p>
        {(spec.dialogue?.length ?? 0) > 0 && (
          <div className="space-y-1 text-sm">
            <div className="text-muted-foreground">Talk with the user:</div>
            {spec.dialogue!.map((d, i) => (
              <div key={i} className="rounded border p-2">
                {Object.entries(d).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
              </div>
            ))}
          </div>
        )}
      </>}
    </Step>
  )
}

// ---------------------------------------------------------------- 3 find
function Details({ d }: { d: Record<string, unknown> }) {
  const regex = (d.regex ?? {}) as Record<string, number>
  const terms = (d.terms ?? {}) as Record<string, number>
  const agent = (Array.isArray(d.agent) ? d.agent : []) as string[]
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">
        How it was found: {Object.keys(regex).length} name hits
        {Object.keys(terms).length ? `, search words: ${Object.keys(terms).join(", ")}` : ""}
        {agent.length ? `, agent terms: ${agent.join(", ")}` : ""}
      </summary>
      <pre className="mt-1 max-h-60 overflow-auto rounded bg-muted/40 p-2">{JSON.stringify(d, null, 2)}</pre>
    </details>
  )
}

function PassageItem({ p, paper, open }: { p: Passage; paper: string; open: Open }) {
  return (
    <li className="rounded border p-2 text-sm">
      <div className="mb-1 flex flex-wrap items-center gap-1 text-xs">
        {p.section && <span className="font-medium">{p.section}</span>}
        <Badge variant="outline">{p.kind ?? "text"}</Badge>
        {p.role && <Badge variant={p.role === "value" ? "secondary" : "outline"}>{p.role === "value" ? "has values" : "context"}</Badge>}
        {(p.columns ?? []).map((c) => <Badge key={c} variant="outline">{c}</Badge>)}
        {(p.subjects?.length ?? 0) > 0 && <span className="text-muted-foreground">for {p.subjects!.join(", ")}</span>}
      </div>
      <button type="button" className="w-full text-left hover:bg-muted" title="Open the paper here"
        onClick={() => open({ paper, start: p.start, end: p.end, label: `Find passage${p.section ? ` (${p.section})` : ""}` })}>
        <span className="line-clamp-3 whitespace-pre-wrap font-mono text-xs">{p.text}</span>
      </button>
      {p.quote && <div className="mt-1 text-xs text-muted-foreground">Marked: “{p.quote}”</div>}
    </li>
  )
}

function FindStep({ hits, closedBook, open, n = 3, title = "Find: papers and passages" }: {
  hits: (FindHit | { _error: string })[]; closedBook: boolean; open: Open; n?: number; title?: string }) {
  const good = hits.filter((h): h is FindHit => !isBroken(h))
  const kept = good.filter((h) => h.screen !== "no").length
  return (
    <Step n={n} title={title} status={`${good.length} papers, ${kept} not screened out`}>
      {good.length === 0 && <p className="text-sm text-muted-foreground">
        {closedBook ? "Closed book run: Find reads no papers." : "No papers found (or find.jsonl is not written yet)."}</p>}
      {hits.length > good.length && <p className="text-sm text-destructive">{hits.length - good.length} lines could not be read.</p>}
      {good.map((h) => (
        <div key={h.paper} className={cn("space-y-2 rounded-md border p-2", h.screen === "no" && "opacity-60")}>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" title={`Open ${h.paper}`} className="font-mono text-sm font-semibold underline"
              onClick={() => open({ paper: h.paper, start: -1, end: -1, label: "Found by this step" })}>{h.paper}</button>
            {(h.sources ?? []).map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
            <Badge variant="outline" className={SCREEN[h.screen ?? "unsure"]}>screen: {h.screen ?? "unsure"}</Badge>
          </div>
          {h.screen_reason && <p className="text-sm text-muted-foreground">{h.screen_reason}</p>}
          <ul className="space-y-1">{(h.passages ?? []).map((p, i) => <PassageItem key={i} p={p} paper={h.paper} open={open} />)}</ul>
          {h.details && Object.keys(h.details).length > 0 && <Details d={h.details} />}
        </div>
      ))}
    </Step>
  )
}

// ---------------------------------------------------------------- 4 extract
function ExtractStep({ rows, open }: { rows: (Row | { _error: string })[]; open: Open }) {
  const live = rows.filter((r) => !isBroken(r) && !r.dropped).length
  return (
    <Step n={4} title="Extract: values read from the papers" status={`${live} rows used, ${rows.length - live} dropped`}>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No rows (or rows.jsonl is not written yet).</p> : (
        <Table label="Extracted rows" head={["#", "paper", "subject", "group", "dose", "time", "value", "paper says", "quote", "note"]}>
          {rows.map((r, i) => isBroken(r)
            ? <tr key={i} className="border-t"><td className="px-2 py-1">{i}</td><td colSpan={9} className="px-2 py-1 text-destructive">{r._error}</td></tr>
            : (
              <tr key={i} className={cn("border-t align-top", r.dropped && "text-muted-foreground opacity-60")}>
                <td className="px-2 py-1 font-mono text-xs">{i}</td>
                <td className="px-2 py-1 font-mono text-xs">{r.paper}</td>
                <td className="px-2 py-1">{r.subject}</td>
                <td className="px-2 py-1 text-xs">{r.patient_group ?? "—"}</td>
                <td className="px-2 py-1 whitespace-nowrap">{r.dose ?? "—"}</td>
                <td className="px-2 py-1 whitespace-nowrap">{r.time_point ?? "—"}</td>
                <td className="px-2 py-1 whitespace-nowrap font-mono">{r.std ? `${r.std.value} ${unitName(r.std.unit)}` : "can't read"}</td>
                <td className="px-2 py-1">{r.raw}</td>
                <td className="px-2 py-1">
                  <Badge variant="outline" className={r.quote_ok ? SCREEN.yes : SCREEN.no}>{r.quote_ok ? "quote ok" : "quote not checked"}</Badge>
                  <button type="button" disabled={(r.quote_start ?? -1) < 0} title="Open the paper here"
                    className="mt-1 block text-left text-xs underline disabled:no-underline"
                    onClick={() => open({ paper: r.paper, start: r.quote_start ?? -1, end: r.quote_end ?? -1, label: `Quote of row ${i}` })}>
                    “{r.quote.length > 90 ? `${r.quote.slice(0, 90)}…` : r.quote}”
                  </button>
                </td>
                <td className="px-2 py-1 text-xs">{r.dropped ? <span>dropped: {r.dropped}</span> : null}{r.note}</td>
              </tr>
            ))}
        </Table>
      )}
    </Step>
  )
}

// ---------------------------------------------------------------- 5 answer
function AnswerStep({ ans, broken }: { ans: Answer | null; broken: string | null }) {
  return (
    <Step n={5} title="Answer" status={ans ? (ans.not_reported ? "not reported" : `${ans.table?.length ?? 0} values`) : "missing"}>
      {!ans ? <Missing file="answer.json" broken={broken} /> : <>
        {ans.sentence && <p className="font-medium">{ans.sentence}</p>}
        {(ans.table?.length ?? 0) > 0 && (
          <Table label="Answer table" head={[...(ans.columns ?? []), "value", "from rows"]}>
            {ans.table!.map((r, i) => (
              <tr key={i} className="border-t">
                {(ans.columns ?? []).map((c) => <td key={c} className="px-2 py-1">{r.cells[c] ?? "—"}</td>)}
                <td className="px-2 py-1 whitespace-nowrap font-mono">{r.value} {unitName(r.unit)}</td>
                <td className="px-2 py-1 font-mono text-xs">{(r.rows ?? []).join(", ")}</td>
              </tr>
            ))}
          </Table>
        )}
        {(ans.groups ?? []).map((g, i) => (
          <div key={i} className="rounded-md border p-2 text-sm">
            <div className="font-medium">{Object.values(g.group ?? {}).join(", ") || "Everything asked"}</div>
            {g.status === "winner" && <p>Winner: <b>{g.winner}</b>{g.margin ? `, ahead by ${g.margin}` : ""}.</p>}
            {g.status === "tie" && <p>Tie{g.margin ? ` (gap ${g.margin})` : ""}.</p>}
            {g.status === "not_reported" && <p>No winner: not reported{(g.missing?.length ?? 0) > 0 ? ` for ${g.missing!.join(", ")}` : ""}.</p>}
            {g.note && <p className="text-xs text-muted-foreground">{g.note}</p>}
            <ol className="list-decimal pl-5 text-muted-foreground">
              {(g.ranking ?? []).map((r, j) => (
                <li key={j}>{r.candidate}{r.cells && Object.values(r.cells).length ? ` (${Object.values(r.cells).join(", ")})` : ""}:{" "}
                  <span className="font-mono">{r.value} {unitName(r.unit)}</span></li>
              ))}
            </ol>
          </div>
        ))}
      </>}
    </Step>
  )
}

// ---------------------------------------------------------------- baseline: answer text and claims
function TextAnswerStep({ n, ta, broken, domain, open }: { n: number; ta: TextAnswer | null; broken: string | null
  domain: string; open: Open }) {
  const tokens = Object.values(ta?.tokens ?? {}).reduce((a, b) => a + b, 0)
  return (
    <Step n={n} title="Answer text" status={ta ? `${ta.citations?.length ?? 0} papers cited` : "missing"}>
      {!ta ? <Missing file="answer_text.json" broken={broken} /> : <>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {ta.cannot_answer && <Badge variant="outline" className={SCREEN.unsure}>said it cannot answer</Badge>}
          {ta.error && <Badge variant="destructive">error: {ta.error}</Badge>}
          <span className="text-muted-foreground">{tokens} tokens · {(ta.seconds ?? 0).toFixed(1)} s</span>
        </div>
        <p className="whitespace-pre-wrap text-sm">{ta.text || "(empty)"}</p>
        {(ta.citations?.length ?? 0) > 0 && (
          <p className="flex flex-wrap items-center gap-1 text-sm"><span className="text-muted-foreground">Cites:</span>
            {ta.citations!.map((c) => <button key={c} type="button" title={`Open ${c} (${domain})`}
              onClick={() => open({ paper: c, start: -1, end: -1, label: "Cited by the answer" })}
              className="rounded-md border px-2 py-0.5 font-mono text-xs hover:bg-muted">{c}</button>)}</p>
        )}
      </>}
    </Step>
  )
}

const CLAIM_COLS = ["value", "subject", "measure", "time", "dose", "patient group", "paper"] as const

function ClaimsStep({ n, tc, broken }: { n: number; tc: TextClaims | null; broken: string | null }) {
  return (
    <Step n={n} title="Claims read from the answer text" status={tc ? `${tc.claims.length} kept, ${tc.dropped.length} dropped` : "not read yet"}>
      {!tc ? (broken ? <Missing file="claims.json" broken={broken} />
        : <p className="text-sm text-muted-foreground">Not read yet: run <code>evqa eval --text</code> on this run.</p>) : <>
        <p className="text-xs text-muted-foreground">Read by {tc.model}. Each claim is one value the answer states.</p>
        {tc.claims.length > 0 && (
          <Table label="Claims" head={[...CLAIM_COLS]}>
            {tc.claims.map((c, i) => (
              <tr key={i} className="border-t align-top" title={c.quote}>
                <td className="px-2 py-1 font-mono">{c.value_text}</td>
                <td className="px-2 py-1">{c.subject || "—"}</td>
                <td className="px-2 py-1">{c.measure || "—"}</td>
                <td className="px-2 py-1 whitespace-nowrap">{c.time_point || "—"}</td>
                <td className="px-2 py-1 whitespace-nowrap">{c.dose || "—"}</td>
                <td className="px-2 py-1 text-xs">{c.patient_group || "—"}</td>
                <td className="px-2 py-1 font-mono text-xs">{c.paper || "—"}</td>
              </tr>
            ))}
          </Table>
        )}
        {tc.dropped.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Dropped claims ({tc.dropped.length})</summary>
            <ul className="mt-1 list-disc pl-5 text-xs">
              {tc.dropped.map((d, i) => <li key={i}><span className="font-mono">{d.claim?.value_text}</span>: {d.why}</li>)}
            </ul>
          </details>
        )}
      </>}
    </Step>
  )
}

// ---------------------------------------------------------------- 6 events
const num = (x: unknown) => (typeof x === "number" ? x : 0)

function EventsStep({ events: every, n = 6 }: { events: RunEvent[]; n?: number }) {
  // a later re-run that found the step's file already there logs "skipped": no work, so only counted
  const events = every.filter((e) => !(e.kind === "info" && e.data?.skipped === true))
  const skipped = every.length - events.length
  const ends = events.filter((e) => e.kind === "end")
  const llm = ends.reduce((acc, e) => {
    const l = (e.data?.llm ?? {}) as Record<string, unknown>
    return { requests: acc.requests + num(l.requests), hits: acc.hits + num(l.cache_hits) }
  }, { requests: 0, hits: 0 })
  const problems = events.filter((e) => e.kind === "problem")
  return (
    <Step n={n} title="Events and LLM calls" status={`${llm.requests} LLM calls (${llm.hits} from cache), ${problems.length} problems`}>
      {skipped > 0 && <p className="text-xs text-muted-foreground">{skipped} later “already done, skipped” lines are left out.</p>}
      {events.length === 0 ? <p className="text-sm text-muted-foreground">No events were logged for this question.</p> : (
        <Table label="Events" head={["step", "what", "seconds", "count", "LLM calls", "from cache", "more"]}>
          {events.map((e, i) => {
            const d = e.data ?? {}
            const l = (d.llm ?? {}) as Record<string, unknown>
            const rest = Object.fromEntries(Object.entries(d).filter(([k]) => !["seconds", "count", "llm"].includes(k)))
            return (
              <tr key={i} className={cn("border-t", e.kind === "problem" && "text-destructive")}>
                <td className="px-2 py-1">{e.step}</td>
                <td className="px-2 py-1">{e.kind}</td>
                <td className="px-2 py-1 font-mono">{d.seconds !== undefined ? String(d.seconds) : ""}</td>
                <td className="px-2 py-1 font-mono">{d.count !== undefined ? String(d.count) : ""}</td>
                <td className="px-2 py-1 font-mono">{l.requests !== undefined ? String(l.requests) : ""}</td>
                <td className="px-2 py-1 font-mono">{l.cache_hits !== undefined ? String(l.cache_hits) : ""}</td>
                <td className="px-2 py-1 font-mono text-xs">{Object.keys(rest).length ? JSON.stringify(rest) : ""}</td>
              </tr>
            )
          })}
        </Table>
      )}
    </Step>
  )
}

// ---------------------------------------------------------------- the pane
/** One question's steps. `score`, when given, replaces the score step's content (the Ask pane shows its own score). */
export function QuestionView({ run, qid, domain, open, score: scoreSlot }: { run: RunDetail; qid: string
  domain: string; open: Open; score?: { status: string; body: ReactNode } }) {
  const item: RunDetail["questions"][string] = run.questions[qid] ?? { spec: null, answer: null, find: [], rows: [] }
  const spec = ok<Spec>(item.spec)
  const ans = ok<Answer>(item.answer)
  const ev = ok(run.eval)
  const score = ev?.questions?.[qid]
  const scoreStep = (n: number) => scoreSlot ? (
    <Step n={n} title="Score against the true answer" status={scoreSlot.status}>{scoreSlot.body}</Step>
  ) : (
    <Step n={n} title="Score against the true answer" status={score ? (score.l3
      ? (score.l3_text ? `L3 text ${score.l3_text.score ?? 0}` : `L3 ${score.l3.score ?? 0}`)
      : `${MARK_WORD[markOf(score).mark]}, answer score ${score.l3_text?.score ?? "none"}`) : "no score"}>
      {score ? <>
        <QuestionScores q={score} />
        {score.facts.length > 0 ? <FactTable q={score} /> : <TargetTable q={score} />}
        {score.facts.length === 0 && !score.targets?.length && score.answerable === false &&
          <p className="text-sm text-muted-foreground">The papers do not hold an answer to this question: the right reply
            is “not reported”.</p>}
      </> : <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          {run.eval && isBroken(run.eval) ? `eval.json could not be read: ${run.eval._error}`
            : run.eval ? "This question has no score yet." : "This run has no score yet."}{" "}
          {!(run.eval && isBroken(run.eval)) && <>Make one with <code>evqa eval runs/evqa/{run.run_id} --text</code>.</>}</p>}
    </Step>
  )
  if (isBaseline(run.config.system)) return (
    <div className="min-w-0 space-y-3">
      <p className="text-sm text-muted-foreground">Baseline run: <Badge variant="outline">{String(run.config.system)}</Badge>.
        It has no Spec, Extract or structured answer, only the papers it read and its answer text.</p>
      <QuestionStep domain={domain} qid={qid} spec={null} />
      <FindStep n={2} title="What it read: papers and passages" hits={item.find ?? []} closedBook={false} open={open} />
      <TextAnswerStep n={3} ta={ok<TextAnswer>(item.answer_text)} domain={domain} open={open}
        broken={isBroken(item.answer_text) ? item.answer_text._error : null} />
      <ClaimsStep n={4} tc={ok<TextClaims>(item.claims)} broken={isBroken(item.claims) ? item.claims._error : null} />
      <EventsStep n={5} events={item.events ?? (run.events ?? []).filter((e) => e.qid === qid)} />
      {scoreStep(6)}
    </div>
  )
  return (
    <div className="min-w-0 space-y-3">
      <QuestionStep domain={domain} qid={qid} spec={spec} />
      <SpecStep spec={spec} broken={isBroken(item.spec) ? item.spec._error : null} />
      <FindStep hits={item.find ?? []} closedBook={!!run.config.closed_book} open={open} />
      <ExtractStep rows={item.rows ?? []} open={open} />
      <AnswerStep ans={ans} broken={isBroken(item.answer) ? item.answer._error : null} />
      <EventsStep events={item.events ?? (run.events ?? []).filter((e) => e.qid === qid)} />
      {scoreStep(7)}
    </div>
  )
}

/** One run in the list: its name in plain words, its score, and (benchmark runs) how the system works. */
function RunButton({ r, on, onPick }: { r: RunItem; on: boolean; onPick: () => void }) {
  const bench = r.kind === "bench"
  return (
    <button type="button" onClick={onPick} aria-current={on ? "true" : undefined}
      className={cn("min-h-11 w-full space-y-1 rounded-md border p-2 text-left text-sm",
        on ? "border-primary bg-primary/5" : "hover:bg-muted")}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium">{r.kind ? runTitle(r) : r.name ?? "(no name)"}</span>
        {!bench && isBaseline(r.system) && <Badge variant="outline">{r.system}</Badge>}
        {!bench && r.closed_book && <Badge variant="outline">closed book</Badge>}
        {typeof r.score === "number" ? <Badge variant="secondary">score {percent(r.score)}</Badge>
          : r.has_eval ? <Badge variant="secondary">scored</Badge> : <Badge variant="outline">no score yet</Badge>}
      </div>
      {bench && r.label && SYSTEMS[r.label] && <div className="text-xs text-muted-foreground">{SYSTEMS[r.label]}</div>}
      <div className="break-all font-mono text-xs text-muted-foreground">{r.run_id}</div>
      {!bench && r.kind !== "ask" && <div className="text-xs text-muted-foreground">{new Date(r.mtime * 1000).toLocaleString()}</div>}
    </button>
  )
}

const SHOW: { id: Mark | ""; label: string }[] = [{ id: "", label: "all" }, { id: "wrong", label: "wrong" },
  { id: "partly", label: "partly right" }, { id: "right", label: "right" }]

export function RunPane({ domain, runId, qid, onPick }: { domain: string; runId: string; qid: string
  onPick: (runId: string, qid: string) => void }) {
  const runs = useRuns()
  const list = runs.data ?? []
  const [everyDomain, setEveryDomain] = useState(false)
  const current = defaultRun(list, everyDomain ? "" : domain, runId)
  const run = useRun(current)
  const [span, setSpan] = useState<PaperSpan | null>(null)
  const [show, setShow] = useState<Mark | "">("")
  if (runs.isPending) return <CardsSkeleton count={2} />
  if (runs.isError) return <ErrorState error={runs.error} />
  if (list.length === 0) return <p className="rounded-md border border-dashed p-3 text-sm">No runs yet. A run appears here
    after <code>evqa run</code>, or after you ask a question in the Ask pane.</p>
  const groups = groupRuns(list, everyDomain ? "" : domain)
  const count = groups.bench.length + groups.ask.length + groups.other.length
  const item = list.find((r) => r.run_id === current)
  const elsewhere = !!item && !everyDomain && !!domain && item.domain !== domain
  const cfg = run.data?.config ?? {}
  const ev = ok(run.data?.eval)
  const qids = run.data ? [...new Set([...Object.keys(run.data.questions), ...Object.keys(ev?.questions ?? {}),
    ...((Array.isArray(cfg.questions) ? cfg.questions : []) as string[])])].sort() : []
  const q = qid && qids.includes(qid) ? qid : qids[0] ?? ""
  const runDomain = typeof cfg.domain === "string" && cfg.domain ? cfg.domain : domain
  const scored = qids.some((x) => markOf(ev?.questions?.[x]).mark !== "none")
  const shown = qids.filter((x) => !show || markOf(ev?.questions?.[x]).mark === show)
  const section = (title: string, items: RunItem[]) => items.length > 0 && (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title} ({items.length})</h3>
      {items.map((r) => <RunButton key={r.run_id} r={r} on={r.run_id === current} onPick={() => onPick(r.run_id, "")} />)}
    </div>
  )
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,300px)_1fr]">
      <div className="space-y-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-base font-semibold">Runs{everyDomain || !domain ? "" : <> for <span className="font-mono">{domain}</span></>} ({count})</h2>
            {domain && <button type="button" className="text-xs underline" onClick={() => setEveryDomain(!everyDomain)}>
              {everyDomain ? `only ${domain}` : `show all domains (${list.length})`}</button>}
          </div>
          {elsewhere && item && <>
            <p className="text-xs text-muted-foreground">Open now: a run from <span className="font-mono">{item.domain ?? "another domain"}</span>.</p>
            <RunButton r={item} on onPick={() => onPick(item.run_id, "")} />
          </>}
          {count === 0 && <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            No runs for {domain} yet. Show all domains to see older runs.</p>}
          {section("Benchmark runs, by system", groups.bench)}
          {section("Other runs, newest first", groups.other)}
          {groups.ask.length > 0 && (
            <details open={groups.ask.some((r) => r.run_id === current) || groups.bench.length + groups.other.length === 0}>
              <summary className="min-h-9 cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Questions asked in the Ask pane ({groups.ask.length})</summary>
              <div className="mt-2 space-y-2">
                {groups.ask.map((r) => <RunButton key={r.run_id} r={r} on={r.run_id === current} onPick={() => onPick(r.run_id, "")} />)}
              </div>
            </details>
          )}
        </div>
        {run.data && (
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Questions of this run ({show ? `${shown.length} of ${qids.length}` : qids.length})</h2>
            {scored && (
              <div className="flex flex-wrap gap-1 text-xs" role="group" aria-label="Show questions">
                {SHOW.map((o) => (
                  <button key={o.id || "all"} type="button" aria-pressed={show === o.id} onClick={() => setShow(o.id)}
                    className={cn("min-h-9 rounded-md border px-2", show === o.id ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
                    {o.label} ({o.id ? qids.filter((x) => markOf(ev?.questions?.[x]).mark === o.id).length : qids.length})
                  </button>
                ))}
              </div>
            )}
            {shown.length === 0 && <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No question here.</p>}
            {shown.map((x) => {
              const s = ev?.questions?.[x]
              const { mark, score } = markOf(s)
              const text = s?.question ?? ok<Spec>(run.data.questions[x]?.spec)?.question
              return (
                <div key={x}>
                  <button type="button" onClick={() => onPick(current, x)} aria-current={x === q ? "true" : undefined}
                    className={cn("min-h-11 w-full min-w-0 space-y-0.5 rounded-md border p-2 text-left text-sm",
                      x === q ? "border-primary bg-primary/5" : "hover:bg-muted")}>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono">{x}</span>
                      {s?.type && <Badge variant="secondary">{s.type}</Badge>}
                      {mark !== "none" && <span className={cn("rounded border px-1.5 py-0.5 text-xs", MARK_CLASS[mark])}>
                        {MARK_WORD[mark]}{mark === "partly" && score !== null ? ` ${score.toFixed(2)}` : ""}</span>}
                      {!run.data.questions[x] && mark === "none" && <span className="font-sans text-xs text-muted-foreground">not started</span>}
                    </span>
                    {text && <span className="line-clamp-2 block text-xs text-muted-foreground">{text}</span>}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className="min-w-0">
        {run.isPending && current && <CardsSkeleton count={2} />}
        {run.isError && <ErrorState error={run.error} />}
        {run.data && !q && <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">This run has no questions yet.</p>}
        {run.data && q && <>
          {item && <p className="mb-3 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{item.kind ? runTitle(item) : item.name ?? item.run_id}</span>
            {" · "}<span className="font-mono">{runDomain}</span>{" · "}question <span className="font-mono">{q}</span>
            {typeof item.score === "number" && <> · whole run: score {percent(item.score)}</>}</p>}
          <QuestionView run={run.data} qid={q} domain={runDomain} open={setSpan} />
        </>}
      </div>
      <PaperDrawer domain={runDomain} span={span} onClose={() => setSpan(null)} />
    </div>
  )
}
