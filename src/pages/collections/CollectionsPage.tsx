/**
 * Collections: every run of the current generator (paperfactory.kgbench) under runs/kgbench/. One row per
 * collection: its status, the idea it was made from, how many papers and questions it has. A collection that is
 * still being made shows what exists so far; the list reloads by itself while one is unfinished.
 */
import { useQuery } from "@tanstack/react-query"
import { SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router"

import { collectionLink, evaluationLink, listCollections } from "@/api/kgbench"
import { StatusBadge } from "@/components/kgbench/status"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export default function CollectionsPage() {
  const navigate = useNavigate()
  const [text, setText] = useState("")
  const query = useQuery({
    queryKey: ["kgbench", "collections"],
    queryFn: ({ signal }) => listCollections(signal),
    refetchInterval: (q) => (q.state.data?.some((c) => c.status === "in_progress") ? 20_000 : false),
  })
  const shown = useMemo(() => {
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (query.data ?? []).filter((c) => words.every((w) => `${c.id} ${c.idea} ${c.status}`.toLowerCase().includes(w)))
  }, [query.data, text])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Collections"
        description="Each collection starts from one research idea: three made-up papers, questions about them, and a private gold answer for every question." />
      {query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        : !query.data ? <TableSkeleton rows={8} />
        : query.data.length === 0 ? <EmptyState title="No collections yet" description="Nothing under runs/kgbench/. The generator writes one folder per collection there." />
        : (
          <Card size="sm">
            <CardHeader className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56 flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input className="h-8 pl-8" type="search" placeholder="Filter by name, idea or status" aria-label="Filter collections"
                  value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">{shown.length} of {query.data.length}</span>
            </CardHeader>
            <CardContent>
              {shown.length === 0 ? <EmptyState title="No collection matches" description="Change the filter to see collections." /> : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-56">Collection</TableHead>
                      <TableHead className="w-52">Status</TableHead>
                      <TableHead>Idea</TableHead>
                      <TableHead className="w-16 text-right">Papers</TableHead>
                      <TableHead className="w-20 text-right">Questions</TableHead>
                      <TableHead className="w-24"><span className="sr-only">Evaluation</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((c) => (
                      <TableRow key={c.id} className="cursor-pointer" onClick={() => void navigate(collectionLink(c.id))}>
                        <TableCell className="align-top">
                          <Link to={collectionLink(c.id)} className="font-mono text-[13px] font-medium break-all whitespace-normal hover:underline"
                            onClick={(e) => e.stopPropagation()}>{c.id}</Link>
                        </TableCell>
                        <TableCell className="align-top whitespace-normal">
                          <StatusBadge status={c.status} stage={c.stage} failedStage={c.failed_stage} />
                        </TableCell>
                        <TableCell className="max-w-0 align-top whitespace-normal text-muted-foreground">
                          <span className="line-clamp-2" title={c.idea}>{c.idea || "No idea text saved"}</span>
                        </TableCell>
                        <TableCell className="text-right align-top tabular-nums">{c.papers}</TableCell>
                        <TableCell className="text-right align-top tabular-nums" title={c.questions === null ? "No questions file yet" : undefined}>
                          {c.questions ?? <span className="text-muted-foreground">not yet</span>}
                        </TableCell>
                        <TableCell className="align-top">
                          <Link to={evaluationLink(c.id)} className="text-primary hover:underline" onClick={(e) => e.stopPropagation()}
                            aria-label={`Evaluation of ${c.id}`}>Evaluation</Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}
    </div>
  )
}
