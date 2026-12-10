/**
 * Scores: the frozen test run (runs/research/test/run1/scores.json and scores.md, written by the scorer). One
 * bar per system for the headline number, the outcome table, the split by question type, every question, and
 * the scorer's own report.
 */
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import Markdown from "react-markdown"
import { Link } from "react-router"
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts"
import remarkGfm from "remark-gfm"

import { isNotFound } from "@/api/client"
import { getScores, type Scores } from "@/api/library"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import { ARMS, countOf, GROUPS, groupOf } from "./outcomes"

const RUN = "run1"
const CHART: ChartConfig = { fsc: { label: "Right and supported", color: "var(--chart-1)" } }
const k = (n?: number) => (n === undefined ? "-" : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))
const typeOf = (family: string) => family.replace(/^authored_/, "")

export default function ScoresPage() {
  const query = useQuery({ queryKey: ["library", "scores", RUN], queryFn: ({ signal }) => getScores(RUN, signal) })
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Scores" description={query.data
        ? `Test ${query.data.run}: ${query.data.questions} questions on papers no system was tuned on. Scored by code, no model involved.`
        : "Test results of all systems."} />
      {query.isError && isNotFound(query.error) && !String(query.error.message).startsWith("no such API endpoint") ? (
        <EmptyState title="No scores here" description={`The test run of the older corpus (runs/research/test/${RUN}) is not on this disk. The results of the current collections are on the Evaluation page.`}>
          <Link to="/evaluation" className="text-sm text-primary hover:underline">Open Evaluation</Link>
        </EmptyState>
      )
        : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        : !query.data ? <TableSkeleton rows={6} columns={8} />
        : <ScoresView scores={query.data} />}
    </div>
  )
}

function ScoresView({ scores }: { scores: Scores }) {
  // best first; the order of the systems stays the same on every tab
  const arms = useMemo(() => Object.entries(scores.arms)
    .map(([name, a]) => ({ name, ...a, fsc: a.outcomes.fsc ?? 0 }))
    .sort((x, y) => y.fsc - x.fsc || x.name.localeCompare(y.name)), [scores])
  const families = useMemo(() => {
    const seen = new Map<string, number>()
    for (const a of arms) {
      for (const [family, o] of Object.entries(a.by_family ?? {})) {
        seen.set(family, Math.max(seen.get(family) ?? 0, Object.values(o).reduce((n, v) => n + v, 0)))
      }
    }
    return [...seen].sort(([x], [y]) => x.localeCompare(y))
  }, [arms])
  const total = scores.questions
  const step = total > 50 ? 20 : total > 20 ? 10 : total > 8 ? 5 : 1
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step)

  return (
    <Tabs defaultValue="summary">
      <TabsList>
        <TabsTrigger value="summary">Summary</TabsTrigger>
        <TabsTrigger value="types">By question type</TabsTrigger>
        <TabsTrigger value="questions">Per question</TabsTrigger>
        <TabsTrigger value="report">Scorer report</TabsTrigger>
      </TabsList>

      <TabsContent value="summary" className="space-y-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Right and supported answers, of {total}</CardTitle>
            <CardDescription>An answer counts only when it is right and the cited characters hold the gold fact.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={CHART} className="aspect-auto w-full" style={{ height: arms.length * 36 + 36 }}
              role="img" aria-label={`Right and supported answers per system: ${arms.map((a) => `${a.name} ${a.fsc}`).join(", ")}`}>
              <BarChart data={arms} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 8 }} barCategoryGap={8}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" domain={[0, total]} ticks={ticks} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={56} />
                <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
                <Bar dataKey="fsc" fill="var(--color-fsc)" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
                  <LabelList dataKey="fsc" position="right" className="fill-foreground" fontSize={12} />
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Outcomes per system</CardTitle>
            <CardDescription>One outcome per question and system. All systems use claude-haiku-5-5.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>System</TableHead>
                  {GROUPS.map((g) => <TableHead key={g.key} className="text-right" title={g.hint}>{g.label}</TableHead>)}
                  <TableHead className="text-right">Model calls</TableHead>
                  <TableHead className="text-right" title="Tokens in / out">Tokens in / out</TableHead>
                  <TableHead className="text-right" title="Median seconds per question">Median s</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {arms.map((a) => (
                  <TableRow key={a.name}>
                    <TableCell className="whitespace-normal">
                      <div className="font-medium">{a.name}</div>
                      <div className="max-w-64 text-xs text-muted-foreground">{ARMS[a.name] ?? ""}</div>
                    </TableCell>
                    {GROUPS.map((g) => (
                      <TableCell key={g.key} className={cn("text-right tabular-nums", g.key === "fsc" && "font-semibold")}>
                        {countOf(a.outcomes, g)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums">{a.cost?.calls ?? "-"}</TableCell>
                    <TableCell className="text-right tabular-nums">{k(a.cost?.tin)} / {k(a.cost?.tout)}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.median_seconds === null ? "-" : Math.round(a.median_seconds)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="types">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Right and supported, by question type</CardTitle>
            <CardDescription>How many questions of each type a system got right with supporting evidence.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Questions</TableHead>
                  {arms.map((a) => <TableHead key={a.name} className="text-right" title={ARMS[a.name]}>{a.name}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {families.map(([family, n]) => (
                  <TableRow key={family}>
                    <TableCell className="font-medium">{typeOf(family)}</TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">{n}</TableCell>
                    {arms.map((a) => <TableCell key={a.name} className="text-right tabular-nums">{a.by_family?.[family]?.fsc ?? 0}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="questions">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Every question</CardTitle>
            <CardDescription>Hover a cell to read what the system answered.</CardDescription>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs" aria-label="Legend">
              {GROUPS.map((g) => <li key={g.key} title={g.hint}><span className={cn("rounded px-1.5 py-0.5", g.tone)}>{g.short}</span> {g.label}</li>)}
            </ul>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">Id</TableHead>
                  <TableHead className="w-24">Type</TableHead>
                  {arms.map((a) => <TableHead key={a.name} title={ARMS[a.name]}>{a.name}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {scores.per_question.map((q) => (
                  <TableRow key={q.qid}>
                    <TableCell className="font-mono text-xs text-muted-foreground">{q.qid}</TableCell>
                    <TableCell><Badge variant="secondary">{typeOf(q.family)}</Badge></TableCell>
                    {arms.map((a) => {
                      const cell = q.arms[a.name]
                      const g = cell ? groupOf(cell.outcome) : undefined
                      return (
                        <TableCell key={a.name} title={cell ? `${cell.outcome}: ${cell.text}` : "not run"}>
                          {cell ? <span className={cn("rounded px-1.5 py-0.5 text-xs", g?.tone ?? "bg-muted")}>{g?.short ?? cell.outcome}</span>
                            : <span className="text-muted-foreground">-</span>}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="report">
        <Card size="sm">
          <CardHeader>
            <CardTitle>scores.md</CardTitle>
            <CardDescription>The scorer's report as written to runs/research/test/{scores.run}/.</CardDescription>
          </CardHeader>
          <CardContent>
            {scores.markdown ? (
              <div className="overflow-x-auto text-sm [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:font-semibold [&_table]:border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_td]:tabular-nums [&_th]:border [&_th]:bg-muted/60 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium">
                <Markdown remarkPlugins={[remarkGfm]}>{scores.markdown}</Markdown>
              </div>
            ) : <p className="text-sm text-muted-foreground">No scores.md beside scores.json.</p>}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
