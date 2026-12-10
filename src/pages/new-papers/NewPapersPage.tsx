/**
 * New papers: a form that asks for one research line of three made-up papers (a method paper, a follow-up paper
 * and a study that re-runs both) and gives questions with the answers they must have. "Check answers" asks the
 * backend to plan the numbers and recompute every answer; nothing is written and no model is called. A form that
 * holds can be saved for the paper generator (data/seed/grow50/requests/<id>.json).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleCheckIcon, PlusIcon, SaveIcon, ShieldCheckIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"
import { type ReactNode, useId, useState } from "react"

import { isConflict } from "@/api/client"
import { checkRequest, getRequestOptions, type CheckResult, type QuestionType } from "@/api/requests"
import { PageHeader } from "@/components/layout/PageHeader"
import { ErrorState } from "@/components/states"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import {
  emptyForm, emptyQuestion, FALLBACK, fromRequest, idProblem, largeOf, systemsOf, toRequest, TYPES, type FormState, type QuestionForm,
} from "./form"

const BENCHMARKS = [
  { label: "Benchmark A", hint: "In-domain" },
  { label: "Benchmark B", hint: "In-domain" },
  { label: "Benchmark Z", hint: "Out-of-domain: only reported, no questions" },
]

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** A select over `options`; a value that is no longer an option (a renamed system) shows as "Choose". */
function Pick({ id, value, options, onChange, placeholder = "Choose" }: {
  id: string; value: string; options: string[]; onChange: (v: string) => void; placeholder?: string
}) {
  return (
    <NativeSelect id={id} className="w-full" value={options.includes(value) ? value : ""} onChange={(e) => onChange(e.target.value)}>
      <NativeSelectOption value="">{placeholder}</NativeSelectOption>
      {options.map((o) => <NativeSelectOption key={o} value={o}>{o}</NativeSelectOption>)}
    </NativeSelect>
  )
}

export default function NewPapersPage() {
  const client = useQueryClient()
  const options = useQuery({ queryKey: ["requests"], queryFn: ({ signal }) => getRequestOptions(signal) })
  const [form, setForm] = useState<FormState>(emptyForm)
  const check = useMutation({
    mutationFn: ({ save, overwrite }: { save: boolean; overwrite?: boolean }) => checkRequest(toRequest(form), save, overwrite),
    onSuccess: (out) => { if (out.saved) void client.invalidateQueries({ queryKey: ["requests"] }) },
  })
  // any edit makes the last check stale
  const edit = (patch: Partial<FormState>) => { setForm((f) => ({ ...f, ...patch })); check.reset() }
  const editAt = (key: "benchmarks" | "baselines" | "measures", i: number, value: string) =>
    edit({ [key]: form[key].map((x, n) => (n === i ? value : x)) })
  const editQuestion = (key: number, patch: Partial<QuestionForm>) =>
    edit({ questions: form.questions.map((q) => (q.key === key ? { ...q, ...patch } : q)) })

  const measures = options.data?.measures ?? FALLBACK.measures
  const depths = options.data?.depths ?? FALLBACK.depths
  const shapes = options.data?.shapes ?? FALLBACK.shapes
  const saved = options.data?.saved ?? []
  const systems = systemsOf(form)
  const large = largeOf(form)
  const inDomain = form.benchmarks.slice(0, 2).map((b) => b.trim()).filter(Boolean)
  const badId = idProblem(form.id)
  const request = toRequest(form)

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="New papers"
        description="Ask for three new made-up papers on one topic and give the questions they must answer. Code plans the numbers so that your answers hold."
        actions={saved.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Start from a saved form</span>
            <NativeSelect size="sm" value="" aria-label="Start from a saved form"
              onChange={(e) => { const r = saved.find((s) => s.id === e.target.value); if (r) { setForm(fromRequest(r)); check.reset() } }}>
              <NativeSelectOption value="">Choose</NativeSelectOption>
              {saved.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.id}</NativeSelectOption>)}
            </NativeSelect>
          </label>
        )} />
      <form className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]" onSubmit={(e) => { e.preventDefault(); check.mutate({ save: false }) }}>
        <div className="space-y-4">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Research line</CardTitle>
              <CardDescription>Three papers: one introduces the method, one a follow-up that compares with it, one re-runs both.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Request id" hint={badId && form.id ? badId : "File name of the saved form, e.g. legal-rerank"}>
                {(id) => <Input id={id} value={form.id} aria-invalid={!!form.id && !!badId} placeholder="legal-rerank"
                  onChange={(e) => edit({ id: e.target.value })} />}
              </Field>
              <Field label="Method" hint="The system of the first paper">
                {(id) => <Input id={id} value={form.method} placeholder="Quillrank" onChange={(e) => edit({ method: e.target.value })} />}
              </Field>
              <Field label="Follow-up method" hint="The system of the second paper">
                {(id) => <Input id={id} value={form.followup} placeholder="Brinsift" onChange={(e) => edit({ followup: e.target.value })} />}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Year">
                  {(id) => <Input id={id} type="number" min={1990} max={2100} value={form.year} placeholder="2023"
                    onChange={(e) => edit({ year: e.target.value })} />}
                </Field>
                <Field label="Depth" hint="Candidates re-ranked">
                  {(id) => (
                    <NativeSelect id={id} className="w-full" value={String(form.depth)} onChange={(e) => edit({ depth: Number(e.target.value) })}>
                      {depths.map((d) => <NativeSelectOption key={d} value={d}>{d}</NativeSelectOption>)}
                    </NativeSelect>
                  )}
                </Field>
              </div>
              {BENCHMARKS.map(({ label, hint }, i) => (
                <Field key={label} label={label} hint={hint} className={i === 0 ? "lg:col-start-1" : undefined}>
                  {(id) => <Input id={id} value={form.benchmarks[i]} placeholder={["Ved-Legal", "Mor-Patents", "Tal-Forum"][i]}
                    onChange={(e) => editAt("benchmarks", i, e.target.value)} />}
                </Field>
              ))}
              {[0, 1, 2].map((i) => (
                <Field key={i} label={`Baseline ${i + 1}`} className={i === 0 ? "lg:col-start-1" : undefined}>
                  {(id) => <Input id={id} value={form.baselines[i]} placeholder={["Kessnet", "Orbdex", "Pellora"][i]}
                    onChange={(e) => editAt("baselines", i, e.target.value)} />}
                </Field>
              ))}
              {[0, 1].map((i) => (
                <Field key={i} label={`Measure ${i + 1}`} className={i === 0 ? "lg:col-start-1" : undefined}>
                  {(id) => (
                    <NativeSelect id={id} className="w-full" value={form.measures[i]} onChange={(e) => editAt("measures", i, e.target.value)}>
                      {measures.map((m) => <NativeSelectOption key={m} value={m}>{m}</NativeSelectOption>)}
                    </NativeSelect>
                  )}
                </Field>
              ))}
              <Field label="Notes (optional)" hint="Free text the introduction of the first paper may use" className="sm:col-span-2 lg:col-span-4">
                {(id) => <Textarea id={id} rows={2} maxLength={600} value={form.notes} onChange={(e) => edit({ notes: e.target.value })} />}
              </Field>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Questions and answers</CardTitle>
              <CardDescription>
                Every answer is about the results as first reported. BM25 and BM25+RM3 are always among the systems.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {form.questions.map((q, n) => (
                <QuestionCard key={q.key} n={n + 1} q={q} systems={systems} large={large} inDomain={inDomain} first={form.benchmarks[0].trim()}
                  measures={form.measures} shapes={shapes} onChange={(patch) => editQuestion(q.key, patch)}
                  onRemove={form.questions.length > 1 ? () => edit({ questions: form.questions.filter((x) => x.key !== q.key) }) : undefined} />
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => edit({ questions: [...form.questions, emptyQuestion()] })}>
                <PlusIcon data-icon="inline-start" />Add a question
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card size="sm" className="xl:sticky xl:top-16">
          <CardHeader>
            <CardTitle>Check and save</CardTitle>
            <CardDescription>The check only plans numbers. It never writes a paper and calls no model.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={check.isPending || !!badId}>
                <ShieldCheckIcon data-icon="inline-start" />Check answers
              </Button>
              <Button type="button" variant="outline" disabled={check.isPending || !!badId} onClick={() => check.mutate({ save: true })}>
                <SaveIcon data-icon="inline-start" />Check and save
              </Button>
            </div>
            {badId && <p className="text-sm text-muted-foreground">{badId}</p>}
            {check.isPending && <p className="text-sm text-muted-foreground" role="status">Checking...</p>}
            {check.isError && (isConflict(check.error) ? (
              <Alert>
                <TriangleAlertIcon />
                <AlertTitle>A form with this id is already saved</AlertTitle>
                <AlertDescription>
                  <Button type="button" size="sm" variant="outline" className="mt-1" onClick={() => check.mutate({ save: true, overwrite: true })}>
                    Replace the saved form
                  </Button>
                </AlertDescription>
              </Alert>
            ) : <ErrorState error={check.error} title="The form could not be checked" />)}
            {check.data && <CheckOutcome out={check.data} />}
            <details className="text-sm">
              <summary className="text-muted-foreground">The form as JSON</summary>
              <pre className="mt-1 max-h-96 overflow-auto rounded-md bg-muted p-2 text-xs">{JSON.stringify(request, null, 1)}</pre>
            </details>
            {options.data && <p className="text-xs text-muted-foreground">Saved forms go to {options.data.folder}/.</p>}
          </CardContent>
        </Card>
      </form>
    </div>
  )
}

function CheckOutcome({ out }: { out: CheckResult }) {
  if (!out.ok) {
    return (
      <Alert variant="destructive">
        <TriangleAlertIcon />
        <AlertTitle>{out.problems.length === 1 ? "1 problem" : `${out.problems.length} problems`}</AlertTitle>
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-4" aria-label="Problems">{out.problems.map((p) => <li key={p} className="break-words">{p}</li>)}</ul>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert role="status">
      <CircleCheckIcon className="text-status-good" />
      <AlertTitle>{out.message.charAt(0).toUpperCase() + out.message.slice(1)}</AlertTitle>
      <AlertDescription>
        <p>Code fixed {out.pins} values and can plan these papers:</p>
        <ul className="mt-1 space-y-1" aria-label="Planned papers">
          {out.papers.map((p) => <li key={p.id}><Badge variant="secondary" className="mr-1.5">{p.type}</Badge>{p.title}</li>)}
        </ul>
        <p className="mt-2">{out.saved ? `Saved to ${out.saved}. No paper was written.` : "Nothing was saved or written."}</p>
      </AlertDescription>
    </Alert>
  )
}

function QuestionCard({ n, q, systems, large, inDomain, first, measures, shapes, onChange, onRemove }: {
  n: number
  q: QuestionForm
  systems: string[]
  large: string[]
  inDomain: string[]
  first: string
  measures: string[]
  shapes: string[]
  onChange: (patch: Partial<QuestionForm>) => void
  onRemove?: () => void
}) {
  const kind = TYPES.find((t) => t.type === q.type)!
  const needsSystem = q.type === "lookup" || q.type === "difference" || q.type === "trend"
  return (
    <fieldset className="rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Question {n}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Type" className="lg:col-span-1">
          {(id) => (
            <NativeSelect id={id} className="w-full" value={q.type}
              onChange={(e) => onChange({ type: e.target.value as QuestionType, answer: "", answers: [] })}>
              {TYPES.map((t) => <NativeSelectOption key={t.type} value={t.type}>{t.label}</NativeSelectOption>)}
            </NativeSelect>
          )}
        </Field>
        <Field label="Question text" className="sm:col-span-2 lg:col-span-3">
          {(id) => <Input id={id} value={q.question} maxLength={600} placeholder="The question as a reader would ask it"
            onChange={(e) => onChange({ question: e.target.value })} />}
        </Field>
        {needsSystem && (
          <Field label="System">
            {(id) => <Pick id={id} value={q.system} options={q.type === "trend" ? large : systems} onChange={(v) => onChange({ system: v })} />}
          </Field>
        )}
        {q.type === "difference" && (
          <Field label="Minus system">
            {(id) => <Pick id={id} value={q.vs} options={systems} onChange={(v) => onChange({ vs: v })} />}
          </Field>
        )}
        <Field label="Benchmark">
          {(id) => q.type === "trend"
            ? <Input id={id} value={first} readOnly disabled placeholder="Benchmark A" />
            : <Pick id={id} value={q.on} options={inDomain} onChange={(v) => onChange({ on: v })} />}
        </Field>
        <Field label="Measure">
          {(id) => <Pick id={id} value={q.measure} options={measures} onChange={(v) => onChange({ measure: v })} />}
        </Field>
        {q.type === "lookup" && (
          <Field label="Setting">
            {(id) => (
              <NativeSelect id={id} className="w-full" value={q.setting} onChange={(e) => onChange({ setting: e.target.value })}>
                <NativeSelectOption value="default">default</NativeSelectOption>
                <NativeSelectOption value="tuned">tuned (large only)</NativeSelectOption>
              </NativeSelect>
            )}
          </Field>
        )}
        {q.type === "list" && (
          <Field label="At or above">
            {(id) => <Input id={id} type="number" step="0.001" min={0} max={1} value={q.above} placeholder="0.450"
              onChange={(e) => onChange({ above: e.target.value })} />}
          </Field>
        )}
        {q.type === "list" ? (
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <div className="text-sm leading-none font-medium" id={`answers-${q.key}`}>Answer: the systems at or above the bound</div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1" role="group" aria-labelledby={`answers-${q.key}`}>
              {systems.map((s) => (
                <label key={s} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={q.answers.includes(s)}
                    onCheckedChange={(v) => onChange({ answers: v === true ? [...q.answers.filter((x) => x !== s), s] : q.answers.filter((x) => x !== s) })} />
                  {s}
                </label>
              ))}
            </div>
          </div>
        ) : (
          <Field label="Answer">
            {(id) => q.type === "best" ? <Pick id={id} value={q.answer} options={systems} onChange={(v) => onChange({ answer: v })} />
              : q.type === "trend" ? <Pick id={id} value={q.answer} options={shapes} onChange={(v) => onChange({ answer: v })} />
              : <Input id={id} inputMode="decimal" value={q.answer} placeholder={q.type === "lookup" ? "0.512" : "0.074"}
                  onChange={(e) => onChange({ answer: e.target.value })} />}
          </Field>
        )}
      </div>
      <div className="mt-2 flex items-start justify-between gap-3">
        <p className="text-xs text-muted-foreground">{kind.hint}</p>
        {onRemove && (
          <Button type="button" variant="ghost" size="xs" className="shrink-0 text-muted-foreground" onClick={onRemove} aria-label={`Remove question ${n}`}>
            <Trash2Icon data-icon="inline-start" />Remove
          </Button>
        )}
      </div>
    </fieldset>
  )
}
