/**
 * Workbench pane: the evaluation (S5). Read-only over a run's eval.json (evqa/eval/prism.py). Totals per run (one
 * column per run when two are compared), where facts were lost (blame per layer, as a bar chart), and per question
 * the true facts with a tick per layer. Clicking a fact opens that question in the Run pane. A table per question
 * type, and a block for the questions the papers cannot answer (should say "not reported"). Everything comes from
 * GET /api/evqa/runs and /api/evqa/runs/{run_id}.
 * Baseline runs (PaperQA2, long context; evqa/baselines) have no structured L2/L3/advisor ("—", does not apply);
 * they are compared on L1 and "L3 text", the answer text scored the same way for every system (`evqa eval --text`).
 * Benchmark runs are scored on the answer text only: the backend fills their per-question part from eval_text.json
 * (no facts, no blame). For those the pane leaves out the step scores and the blame chart, and shows every question
 * as a coloured square (QuestionMap) and one table row (QuestionRows) with the true values found.
 * The run pickers list the runs of the chosen domain (runList.ts).
 */
import { Check, X } from "lucide-react"
import { useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { type Blame, type FactScore, type QuestionScore, type RunEval, type RunItem, isBaseline, isBroken, useRun,
  useRuns }
  from "@/api/evqaRuns"
import { CardsSkeleton, ErrorState } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig }
  from "@/components/ui/chart"
import { cn } from "@/lib/utils"

import { MARK_CLASS, MARK_WORD, type Mark, defaultRun, flat, groupRuns, markOf, percent, runTitle } from "./runList"

const BLAME: { key: Blame; label: string }[] = [
  { key: "L0", label: "not in paper" }, { key: "find", label: "Find" }, { key: "extract", label: "Extract" },
  { key: "answer", label: "Answer" }, { key: "none", label: "in answer" },
  { key: "unscored", label: "not scored yet" },
]
const BLAME_LABEL = Object.fromEntries(BLAME.map((b) => [b.key, b.label])) as Record<Blame, string>
const METRICS: { key: string; label: string; help: string }[] = [
  { key: "l0", label: "L0 in paper", help: "share of true facts the paper really states" },
  { key: "l1_paper", label: "L1 right papers", help: "share of the papers holding the answer that Find passed on" },
  { key: "l1", label: "L1 found", help: "share of facts whose passage Find kept" },
  { key: "l2_recall", label: "L2 read (recall)", help: "share of facts Extract read with the right value" },
  { key: "l2_complete", label: "L2 whole fact",
    help: "share of facts read with the right value and every label (drug, measure, comparator, dose, time, patients); patient labels in other words count as misses until checked" },
  { key: "l2_precision", label: "L2 right (precision)", help: "share of read rows that are true facts" },
  { key: "l3", label: "L3 answer", help: "how well the final answer matches the true answer (answerable questions)" },
  { key: "l3_text", label: "Answer score (L3 text)",
    help: "how much of the true answer the answer text gets right, scored the same way for every system" },
  { key: "advisor", label: "Advisor", help: "share of spec checks the advisor got right" },
]

const share = (v: number | undefined | null) => (v === undefined || v === null ? "—" : v.toFixed(2))
const TYPE_LABEL: Record<string, string> = {
  lookup: "look up a value", effect: "A vs B", best: "which is best", trend: "change over time or dose",
  list: "which studies", conflict: "papers disagree", absent: "not in the papers", near_miss: "close, but not there",
  out_of_scope: "off topic",
}

/** null / undefined: the layer does not apply (a baseline run has no Extract step). */
export function Tick({ on, label }: { on: boolean | null | undefined; label: string }) {
  if (on === null || on === undefined) return <span aria-label={`${label}: does not apply`} className="text-muted-foreground">—</span>
  return on
    ? <Check aria-label={`${label}: yes`} className="size-4 text-emerald-600" />
    : <X aria-label={`${label}: no`} className="size-4 text-destructive" />
}

export function BlameBadge({ blame }: { blame: Blame }) {
  return <Badge variant={blame === "none" ? "secondary" : "outline"}
    className={cn(blame !== "none" && "border-amber-600/60 text-amber-800 dark:text-amber-300")}>
    {blame === "none" ? "in answer" : blame === "unscored" ? "not scored yet" : `lost at ${BLAME_LABEL[blame] ?? blame}`}
  </Badge>
}

/** The true facts of one question: a tick per layer and where the fact was lost. */
export function FactTable({ q, other, onPick }: { q: QuestionScore; other?: QuestionScore; onPick?: () => void }) {
  const otherBlame = new Map((other?.facts ?? []).map((f) => [f.id, f.blame]))
  const cols = ["fact", "paper", "L0", "L1", "L2", "in answer", "lost at", ...(other ? ["other run"] : [])]
  return (
    <div className="overflow-x-auto rounded-md border">
      <table aria-label={`True facts of ${q.qid}`} className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{cols.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {q.facts.map((f: FactScore) => (
            <tr key={f.id} onClick={onPick} className={cn("border-t", onPick && "cursor-pointer hover:bg-muted")}>
              <td className="px-2 py-1 font-mono text-xs">
                {onPick ? <button type="button" className="underline">{f.id}</button> : f.id}
              </td>
              <td className="px-2 py-1 font-mono text-xs">{f.paper}</td>
              <td className="px-2 py-1"><Tick on={f.l0} label="L0" /></td>
              <td className="px-2 py-1"><Tick on={f.l1} label="L1" /></td>
              <td className="px-2 py-1"><Tick on={f.l2} label="L2" /></td>
              <td className="px-2 py-1"><Tick on={f.in_answer} label="in answer" /></td>
              <td className="px-2 py-1"><BlameBadge blame={f.blame} /></td>
              {other && <td className="px-2 py-1">{otherBlame.has(f.id) ? <BlameBadge blame={otherBlame.get(f.id)!} /> : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** One line of scores for a question, and the advisor's failed checks. Scores that do not apply are left out. */
export function QuestionScores({ q }: { q: QuestionScore }) {
  const t = q.l3_text
  const chips = ([["L0", q.l0], ["L1", q.l1], ["L2 recall", q.l2?.recall], ["L2 precision", q.l2?.precision],
    ["L3", q.l3?.score], ["advisor", q.advisor?.score], [q.l3 ? "L3 text" : "answer score", t?.score],
    ["true values found", t?.recall], ["stated values that are true", t?.precision]] as [string, number | null | undefined][])
    .filter(([, v]) => v !== null && v !== undefined)
  const exact = q.l3 ? q.l3.exact : t?.exact
  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {chips.map(([k, v]) => (
          <span key={k} className="rounded-md border px-2 py-0.5"><b>{k}</b> {share(v)}</span>
        ))}
        {!q.l3 && typeof t?.claims === "number" &&
          <span className="rounded-md border px-2 py-0.5"><b>values the answer states</b> {t.claims}</span>}
        {exact && <Badge>{q.answerable === false ? "said not reported" : "exact answer"}</Badge>}
        {(q.l3?.hallucination || t?.hallucination) && <Badge variant="destructive">made up a value</Badge>}
        {q.l3?.near_miss_trap && <Badge variant="destructive">used a close but wrong fact</Badge>}
        {!q.l3 && q.answerable !== false && (t?.said_not_reported || t?.cannot_answer) &&
          <Badge variant="outline" className="border-amber-600/60">said it could not answer</Badge>}
      </div>
      {(q.missing_files?.length ?? 0) > 0 &&
        <p className="text-xs text-destructive">Files missing: {q.missing_files!.join(", ")}</p>}
      {(q.advisor?.mismatches?.length ?? 0) > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground">
          {q.advisor!.mismatches.map((m) => <li key={m}>Advisor: {m}</li>)}
        </ul>
      )}
    </div>
  )
}

/** The true values of one question and whether the answer text states each (runs scored on the answer text). */
export function TargetTable({ q }: { q: QuestionScore }) {
  const targets = q.targets ?? []
  if (targets.length === 0) return null
  const found = targets.filter((t) => t.found).length
  return (
    <div className="space-y-1">
      <p className="text-sm">The answer states <b>{found} of {targets.length}</b> true value{targets.length === 1 ? "" : "s"}.</p>
      <div className="overflow-x-auto rounded-md border">
        <table aria-label={`True values of ${q.qid}`} className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>{["true value", "in the answer?", "id"].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {targets.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="px-2 py-1">{t.truth || t.id}</td>
                <td className="px-2 py-1"><span className="flex items-center gap-1"><Tick on={t.found} label="in the answer" />
                  {t.found ? "yes" : "missing"}</span></td>
                <td className="px-2 py-1 font-mono text-xs text-muted-foreground">{t.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function BlameChart({ evals }: { evals: RunEval[] }) {
  const keys = evals.map((_, i) => `run${i}`)
  const config = Object.fromEntries(evals.map((e, i) => [keys[i],
    { label: e.config_name ?? e.run_id, color: `var(--chart-${i + 1})` }])) satisfies ChartConfig
  const used = BLAME.filter((b) => b.key !== "unscored" || evals.some((e) => (e.totals?.blame?.unscored ?? 0) > 0))
  const data = used.map((b) => ({ layer: b.label,
    ...Object.fromEntries(evals.map((e, i) => [keys[i], e.totals?.blame?.[b.key] ?? 0])) }))
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full max-w-xl" role="figure"
      aria-label="Facts lost per step">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="layer" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} interval={0} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
        <ChartTooltip cursor={{ fillOpacity: 0.3 }} content={<ChartTooltipContent />} />
        {evals.length > 1 && <ChartLegend verticalAlign="top" content={<ChartLegendContent />} />}
        {keys.map((k) => <Bar key={k} dataKey={k} fill={`var(--color-${k})`} radius={[4, 4, 0, 0]} maxBarSize={28}
          isAnimationActive={false} />)}
      </BarChart>
    </ChartContainer>
  )
}

function Totals({ evals, titles }: { evals: RunEval[]; titles: Record<string, string> }) {
  const value = (e: RunEval, key: string) => (e.totals as unknown as Record<string, number | null | undefined>)?.[key]
  const shown = METRICS.filter((m) => evals.some((e) => typeof value(e, m.key) === "number"))
  const left = METRICS.length - shown.length
  const facts = evals.some((e) => typeof e.totals?.facts === "number")
  const count = (e: RunEval) => e.totals?.questions ?? Object.keys(e.questions ?? {}).length
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto rounded-md border">
        <table aria-label="Totals" className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr><th className="px-2 py-1.5 font-medium">score</th>
              {evals.map((e) => <th key={e.run_id} className="px-2 py-1.5 font-medium">
                {e.config_name ?? titles[e.run_id] ?? e.run_id}{e.closed_book ? " (closed book)" : ""}
                {isBaseline(e.system) && <Badge variant="outline" className="ml-1">{e.system}</Badge>}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.key} className="border-t">
                <td className="px-2 py-1" title={m.help}>{m.label}<div className="text-xs text-muted-foreground">{m.help}</div></td>
                {evals.map((e) => {
                  const v = value(e, m.key)
                  return (
                    <td key={e.run_id} className="px-2 py-1 font-mono">
                      <div className="flex items-center gap-2">
                        <span className="w-10">{share(v)}</span>
                        <div className="h-2 w-24 rounded bg-muted"><div className="h-2 rounded bg-primary"
                          style={{ width: `${Math.max(0, Math.min(1, v ?? 0)) * 100}%` }} /></div>
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
            <tr className="border-t text-muted-foreground">
              <td className="px-2 py-1">questions{facts ? " · true facts" : ""} · fully right answers</td>
              {evals.map((e) => <td key={e.run_id} className="px-2 py-1 font-mono">
                {count(e)}{facts ? ` · ${e.totals?.facts ?? 0}` : ""} · {e.totals?.l3_exact ?? e.totals?.l3_text_exact ?? 0}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      {left > 0 && <p className="text-xs text-muted-foreground">{left} step score{left === 1 ? "" : "s"} (such as L1 found, L2
        read) {left === 1 ? "is" : "are"} left out: {evals.length > 1 ? "these runs were" : "this run was"} scored on the
        answer text only.</p>}
    </div>
  )
}

/** One row per question type: how many, the L3 score, exact answers (for the "not in the papers" kinds, L3 is the
 * share that said "not reported"). */
function TypeTable({ ev }: { ev: RunEval }) {
  const rows = Object.entries(ev.totals?.per_type ?? {})
  if (rows.length === 0) return null
  const text = rows.some(([, r]) => r.l3_text !== undefined)
  const l3 = rows.some(([, r]) => typeof r.l3 === "number")
  const made = rows.some(([, r]) => r.hallucination !== undefined)
  return (
    <div className="overflow-x-auto rounded-md border">
      <table aria-label="Scores per question type" className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>{["type", "questions", ...(l3 ? ["L3"] : []), ...(text ? [l3 ? "L3 text" : "answer score"] : []),
            "fully right", ...(made ? ["made up a value"] : [])].map((h) =>
            <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([t, r]) => (
            <tr key={t} className="border-t">
              <td className="px-2 py-1"><span className="font-mono text-xs">{t}</span>
                <div className="text-xs text-muted-foreground">{TYPE_LABEL[t] ?? ""}</div></td>
              <td className="px-2 py-1 font-mono">{r.questions}</td>
              {l3 && <td className="px-2 py-1 font-mono">{share(r.l3)}</td>}
              {text && <td className="px-2 py-1 font-mono">{share(r.l3_text)}</td>}
              <td className="px-2 py-1 font-mono">{r.exact ?? ""}{typeof r.exact === "number" && r.questions ? ` of ${r.questions}` : ""}</td>
              {made && <td className="px-2 py-1 font-mono">{r.hallucination === undefined ? "" : share(r.hallucination)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Questions the papers cannot answer: did the system say "not reported", or make up a value? */
function NotReportedBlock({ ev }: { ev: RunEval }) {
  const nr = ev.totals?.not_reported
  if (!nr || nr.questions === 0) return null
  const items: [string, number | null, string][] = [
    ["said “not reported”", nr.accuracy, "higher is better"],
    ["made up a value", nr.hallucination, "lower is better"],
    ["used a close but wrong fact", nr.near_miss_trap, "near-miss questions only; lower is better"],
  ]
  return (
    <section aria-label="Not in the papers" className="space-y-1 rounded-md border p-3">
      <h3 className="text-sm font-semibold">Questions the papers cannot answer ({nr.questions})</h3>
      <div className="flex flex-wrap gap-2 text-sm">
        {items.map(([k, v, help]) => <span key={k} title={help} className="rounded-md border px-2 py-0.5">
          {k} <b className="font-mono">{share(v)}</b></span>)}
      </div>
      <p className="text-xs text-muted-foreground">These questions have no true facts, so the fact steps (L1, L2) do
        not apply and are left out of the scores above.</p>
    </section>
  )
}

/** The same check on the answer text (`evqa eval --text`): the only one a baseline run has. */
function TextNotReportedBlock({ ev }: { ev: RunEval }) {
  const nr = ev.totals?.text_not_reported
  if (!nr || nr.questions === 0) return null
  const alone = !ev.totals?.not_reported?.questions
  return (
    <section aria-label="Not in the papers, answer text" className="space-y-1 rounded-md border p-3">
      <h3 className="text-sm font-semibold">{alone ? "Questions the papers cannot answer" : "Same questions, judged on the answer text"} ({nr.questions})</h3>
      <div className="flex flex-wrap gap-2 text-sm">
        <span title="higher is better" className="rounded-md border px-2 py-0.5">
          said “not reported” <b className="font-mono">{share(nr.accuracy)}</b></span>
        <span title="lower is better" className="rounded-md border px-2 py-0.5">
          made up a value <b className="font-mono">{share(nr.hallucination)}</b></span>
      </div>
    </section>
  )
}

function useEval(runId: string) {
  const q = useRun(runId)
  const ev = q.data?.eval
  return { q, ev: ev && !isBroken(ev) ? ev : null, broken: ev && isBroken(ev) ? ev._error : null }
}

function RunSelect({ runs, value, onChange, label, empty }: { runs: RunItem[]; value: string
  onChange: (v: string) => void; label: string; empty?: string }) {
  return (
    <label className="text-sm">{label}{" "}
      <select aria-label={label} className="max-w-full rounded border bg-background p-2" value={value}
        onChange={(e) => onChange(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {runs.map((r) => <option key={r.run_id} value={r.run_id}>
          {r.kind ? runTitle(r) : `${isBaseline(r.system) ? `[${r.system}] ` : ""}${r.name ?? r.run_id}${r.closed_book ? " (closed book)" : ""}`}
          {typeof r.score === "number" ? ` · score ${percent(r.score)}` : r.has_eval ? "" : " (no score yet)"} · {r.run_id}
        </option>)}
      </select>
    </label>
  )
}

const MARKS: Mark[] = ["right", "partly", "wrong"]

/** Every question as one small square, coloured by its score: the whole run at a glance. Click one to open it. */
function QuestionMap({ ev, title, onOpen }: { ev: RunEval; title: string; onOpen: (qid: string) => void }) {
  const items = Object.entries(ev.questions ?? {}).map(([qid, q]) => ({ qid, q, ...markOf(q) }))
  const n = (m: Mark) => items.filter((i) => i.mark === m).length
  return (
    <div className="space-y-2" role="group" aria-label={`Question map of ${title}`}>
      <p className="text-sm"><span className="font-medium">{title}</span>: {MARKS.map((m) => `${n(m)} ${MARK_WORD[m]}`).join(" · ")}
        {n("none") > 0 ? ` · ${n("none")} without a score` : ""}</p>
      <div className="flex flex-wrap gap-1">
        {items.map((i) => (
          <button key={i.qid} type="button" onClick={() => onOpen(i.qid)}
            title={`${i.qid}${i.q.type ? ` (${i.q.type})` : ""}: ${MARK_WORD[i.mark]}${i.score === null ? "" : `, score ${share(i.score)}`}`}
            aria-label={`${i.qid}: ${MARK_WORD[i.mark]}`}
            className={cn("flex size-7 items-center justify-center rounded border font-mono text-[10px] hover:ring-2 hover:ring-primary",
              MARK_CLASS[i.mark])}>
            {i.qid.replace(/^.*-/, "")}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Runs scored on the answer text: one table row per question. `filter` keeps the rows with that mark. */
function QuestionRows({ ev, other, onOpen }: { ev: RunEval; other: RunEval | null; onOpen: (qid: string) => void }) {
  const [filter, setFilter] = useState<Mark | "">("")
  const items = Object.entries(ev.questions ?? {}).map(([qid, q]) => ({ qid, q, ...markOf(q) }))
  const shown = items.filter((i) => !filter || i.mark === filter)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Show questions">
        {(["", ...MARKS] as (Mark | "")[]).map((m) => {
          const count = m ? items.filter((i) => i.mark === m).length : items.length
          return (
            <button key={m || "all"} type="button" aria-pressed={filter === m} onClick={() => setFilter(m)}
              className={cn("min-h-9 rounded-md border px-3", filter === m ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
              {m ? MARK_WORD[m] : "all"} ({count})
            </button>
          )
        })}
      </div>
      {shown.length === 0 ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">No question here.</p> : (
        <div className="overflow-x-auto rounded-md border">
          <table aria-label="Score per question" className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>{["question", "type", "result", "score", "true values found", ...(other ? ["other run"] : [])].map((h) =>
                <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map(({ qid, q, mark, score }) => {
                const targets = q.targets ?? []
                const o = other ? markOf(other.questions?.[qid]) : null
                return (
                  <tr key={qid} className="cursor-pointer border-t align-top hover:bg-muted" onClick={() => onOpen(qid)}>
                    <td className="px-2 py-1.5">
                      <button type="button" className="font-mono text-xs font-semibold underline">{qid}</button>
                      {q.question && <div className="max-w-xl text-xs text-muted-foreground">{q.question}</div>}
                    </td>
                    <td className="px-2 py-1.5"><Badge variant="secondary" title={TYPE_LABEL[q.type] ?? ""}>{q.type || "?"}</Badge></td>
                    <td className="px-2 py-1.5">
                      <span className={cn("inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs", MARK_CLASS[mark])}>
                        {q.answerable === false ? (mark === "right" ? "said not reported" : q.l3_text?.hallucination ? "made up a value" : MARK_WORD[mark])
                          : MARK_WORD[mark]}</span>
                    </td>
                    <td className="px-2 py-1.5 font-mono">{score === null ? "" : share(score)}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {targets.length ? `${targets.filter((t) => t.found).length} of ${targets.length}`
                        : q.answerable === false ? <span className="text-xs text-muted-foreground">none to find</span> : ""}</td>
                    {o && <td className="px-2 py-1.5">
                      <span className={cn("inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs", MARK_CLASS[o.mark])}>
                        {MARK_WORD[o.mark]}{o.score === null ? "" : ` ${share(o.score)}`}</span></td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function EvalPane({ runId, onRun, onOpen, domain = "" }: { runId: string; onRun: (runId: string) => void
  onOpen: (runId: string, qid: string) => void; domain?: string }) {
  const runs = useRuns()
  const [other, setOther] = useState("")
  const list = runs.data ?? []
  const current = defaultRun(list, domain, runId, true)
  const item = list.find((r) => r.run_id === current)
  // the runs to pick from: those of the chosen domain; a run opened by a link from another domain stays in the list
  const mine = flat(groupRuns(list, domain))
  const options = mine.length === 0 ? flat(groupRuns(list, "")) : item && !mine.includes(item) ? [item, ...mine] : mine
  const a = useEval(current)
  const b = useEval(other)
  if (runs.isPending) return <CardsSkeleton count={2} />
  if (runs.isError) return <ErrorState error={runs.error} />
  if (list.length === 0) return <p className="rounded-md border border-dashed p-3 text-sm">No runs yet. A run appears here
    after <code>evqa run</code>, or after you ask a question in the Ask pane.</p>
  const evals = [a.ev, other ? b.ev : null].filter((e): e is RunEval => !!e)
  const titles = Object.fromEntries(list.map((r) => [r.run_id, runTitle(r)]))
  const blame = evals.some((e) => e.totals?.blame)
  const cards = !!a.ev && Object.values(a.ev.questions ?? {}).some((q) => q.facts?.length > 0 || q.l3)
  const nq = Object.keys(a.ev?.questions ?? {}).length
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <RunSelect runs={options} value={current} onChange={(r) => { setOther(""); onRun(r) }} label="Run" />
        <RunSelect runs={options.filter((r) => r.run_id !== current)} value={other} onChange={setOther}
          label="Compare with" empty="(none)" />
      </div>
      {item?.domain && domain && item.domain !== domain && <p className="text-sm text-muted-foreground">
        This run is from <span className="font-mono">{item.domain}</span>, not from <span className="font-mono">{domain}</span>.</p>}
      {a.q.isPending && <CardsSkeleton count={1} />}
      {a.q.isError && <ErrorState error={a.q.error} />}
      {a.broken && <p className="text-sm text-destructive">eval.json could not be read: {a.broken}</p>}
      {a.ev && isBaseline(a.ev.system) && a.ev.totals?.l3_text === undefined &&
        <p className="rounded-md border border-dashed p-3 text-sm">This baseline run has no answer-text score yet, so its
          facts show “not scored yet”. Make one with <code>evqa eval runs/evqa/{current} --text</code>.</p>}
      {a.q.data && !a.ev && !a.broken && <p className="rounded-md border border-dashed p-3 text-sm">
        This run has no score yet. Make one with <code>evqa eval runs/evqa/{current} --text</code>.</p>}
      {other && b.q.data && !b.ev && <p className="text-sm text-muted-foreground">The run to compare has no score yet.</p>}
      {evals.length > 0 && a.ev && <>
        <section className="grid gap-4 xl:grid-cols-2">
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Scores (0 = none, 1 = all)</h2>
            <Totals evals={evals} titles={titles} />
            <NotReportedBlock ev={a.ev} />
            <TextNotReportedBlock ev={a.ev} />
          </div>
          <div className="space-y-3">
            {blame && <>
              <h2 className="text-base font-semibold">Where the true facts got lost</h2>
              <BlameChart evals={evals} />
              <p className="text-xs text-muted-foreground">Each fact counts once, at the first step that lost it.
                “in answer” means nothing lost it.</p>
            </>}
            {nq > 0 && <>
              <h2 className="text-base font-semibold">Every question at a glance</h2>
              {evals.map((e) => <QuestionMap key={e.run_id} ev={e} title={e.config_name ?? titles[e.run_id] ?? e.run_id}
                onOpen={(qid) => onOpen(e.run_id, qid)} />)}
              <p className="text-xs text-muted-foreground">One square per question, with the end of its id. Green is fully
                right, yellow partly right, red wrong. Click a square to see that question in the Run pane.</p>
            </>}
            <h2 className="text-base font-semibold">By question type</h2>
            <TypeTable ev={a.ev} />
          </div>
        </section>
        {(a.ev.unknown_questions?.length ?? 0) > 0 && <p className="text-xs text-muted-foreground">
          Questions without a true answer (not scored): {a.ev.unknown_questions!.join(", ")}</p>}
        {nq === 0 && <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          This run has totals but no score per question yet. <code>evqa eval runs/evqa/{current} --text</code> writes them.</p>}
        {nq > 0 && <section className="space-y-4">
          <h2 className="text-base font-semibold">Per question ({nq}){cards ? " (click a fact to see the run)" : ": click a row to see the run"}</h2>
          {!cards && <QuestionRows ev={a.ev} other={other ? b.ev : null} onOpen={(qid) => onOpen(current, qid)} />}
          {cards && Object.entries(a.ev.questions ?? {}).map(([qid, q]) => (
            <div key={qid} className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="font-mono text-sm font-semibold underline"
                  onClick={() => onOpen(current, qid)}>{qid}</button>
                <Badge variant="secondary">{q.type}</Badge>
              </div>
              <QuestionScores q={q} />
              {q.facts.length > 0 &&
                <FactTable q={q} other={b.ev?.questions?.[qid]} onPick={() => onOpen(current, qid)} />}
              {q.facts.length === 0 && <TargetTable q={q} />}
            </div>
          ))}
        </section>}
      </>}
    </div>
  )
}
