/**
 * Evaluation, all collections: which answering systems (N, PaperQA2) ran on which collection and their totals,
 * read from whatever answer and score files exist. A collection without files shows "not run yet".
 */
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { Link, useNavigate } from "react-router"

import { evaluationLink, listEvaluations, type Arm, type EvaluationRow } from "@/api/kgbench"
import { PrivateNote, StatusBadge } from "@/components/kgbench/status"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { armLine, SYSTEMS } from "./outcome"

const FAMILIES = ["N", "PaperQA2"]

/** Sums over the collections, per evaluation: only reports of the current scorer on a collection's own questions. */
function totals(rows: EvaluationRow[]) {
  const out = new Map<string, Record<string, { complete: number; questions: number; collections: number }>>()
  for (const row of rows) {
    for (const run of row.runs) {
      for (const arm of run.arms) {
        if (!run.own_questions || arm.format !== "kgbench" || arm.variant) continue
        const entry = out.get(run.id) ?? {}
        const sum = entry[arm.family] ?? { complete: 0, questions: 0, collections: 0 }
        entry[arm.family] = { complete: sum.complete + (arm.rubric_complete ?? 0), questions: sum.questions + (arm.questions ?? 0), collections: sum.collections + 1 }
        out.set(run.id, entry)
      }
    }
  }
  return [...out].sort(([a], [b]) => a.localeCompare(b))
}

export default function EvaluationPage() {
  const navigate = useNavigate()
  const query = useQuery({ queryKey: ["kgbench", "evaluation"], queryFn: ({ signal }) => listEvaluations(signal), refetchInterval: 60_000 })
  const sums = useMemo(() => totals(query.data ?? []), [query.data])
  const others = useMemo(() => [...new Set((query.data ?? []).flatMap((r) => r.runs.flatMap((run) => run.arms.map((a) => a.family))))]
    .filter((f) => !FAMILIES.includes(f)).sort(), [query.data])
  const families = [...FAMILIES, ...others]

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader title="Evaluation"
        description="Two systems answer the questions of each collection from the papers alone. A scorer then compares each answer with the private gold." />
      <PrivateNote>Scores come from the private gold. They are shown only in this inspection tool; no answering system ever sees the gold or these results.</PrivateNote>
      {query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        : !query.data ? <TableSkeleton rows={8} />
        : query.data.length === 0 ? <EmptyState title="No collections yet" description="Nothing under runs/kgbench/." />
        : (
          <>
            {sums.length > 0 && (
              <Card size="sm" aria-label="Totals">
                <CardHeader>
                  <CardTitle>Totals over all scored collections</CardTitle>
                  <CardDescription>Complete = the answer has every required point and needed caveat, contradicts nothing and draws no listed wrong conclusion ("rubric complete").</CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-40">Evaluation</TableHead>
                        {FAMILIES.map((f) => <TableHead key={f} title={SYSTEMS[f]}>{f}</TableHead>)}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sums.map(([id, entry]) => (
                        <TableRow key={id}>
                          <TableCell className="font-medium">{id}</TableCell>
                          {FAMILIES.map((f) => (
                            <TableCell key={f} className="tabular-nums">
                              {entry[f] ? `${entry[f].complete} of ${entry[f].questions} complete (${entry[f].collections} ${entry[f].collections === 1 ? "collection" : "collections"})`
                                : <span className="text-muted-foreground">not scored yet</span>}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
            <Card size="sm">
              <CardHeader>
                <CardTitle>Per collection</CardTitle>
                <CardDescription>Open a collection to see every question with both answers side by side.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-56">Collection</TableHead>
                      <TableHead className="w-44">Status</TableHead>
                      <TableHead className="w-20 text-right">Questions</TableHead>
                      {families.map((f) => <TableHead key={f} title={SYSTEMS[f]}>{f}</TableHead>)}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {query.data.map((row) => (
                      <TableRow key={row.id} className="cursor-pointer" onClick={() => void navigate(evaluationLink(row.id))}>
                        <TableCell className="align-top">
                          <Link to={evaluationLink(row.id)} className="font-mono text-[13px] font-medium break-all whitespace-normal hover:underline"
                            onClick={(e) => e.stopPropagation()} title={row.idea}>{row.id}</Link>
                        </TableCell>
                        <TableCell className="align-top whitespace-normal"><StatusBadge status={row.status} /></TableCell>
                        <TableCell className="text-right align-top tabular-nums">{row.questions ?? "-"}</TableCell>
                        {families.map((f) => <TableCell key={f} className="align-top whitespace-normal"><FamilyCell row={row} family={f} /></TableCell>)}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
    </div>
  )
}

/** Every result of one system on one collection: a line per evaluation (and per version of the system). */
function FamilyCell({ row, family }: { row: EvaluationRow; family: string }) {
  const lines: { run: string; arm: Arm }[] = row.runs.flatMap((run) => run.arms.filter((a) => a.family === family).map((arm) => ({ run: run.id, arm })))
  if (lines.length === 0) return <span className="text-muted-foreground">not run yet</span>
  return (
    <ul className="space-y-0.5">
      {lines.map(({ run, arm }) => (
        <li key={`${run} ${arm.id}`} className="tabular-nums">
          <span className="text-muted-foreground">{run}{arm.variant ? ` (${arm.variant})` : ""}: </span>{armLine(arm)}
        </li>
      ))}
    </ul>
  )
}
