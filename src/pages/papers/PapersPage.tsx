/** Papers: pick a corpus, filter the list, open a paper. */
import { useQuery } from "@tanstack/react-query"
import { SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router"

import { listPapers, paperLink } from "@/api/library"
import { CorpusPicker } from "@/components/CorpusPicker"
import { PageHeader } from "@/components/layout/PageHeader"
import { EmptyState, ErrorState, TableSkeleton } from "@/components/states"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { useCorpus } from "@/hooks/use-corpus"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export default function PapersPage() {
  const { query: corpora, corpus, corpora: all, pick } = useCorpus()
  const navigate = useNavigate()
  const [text, setText] = useState("")
  const [type, setType] = useState("")
  const papers = useQuery({
    queryKey: ["library", corpus?.id, "papers"],
    queryFn: ({ signal }) => listPapers(corpus!.id, signal),
    enabled: !!corpus,
  })
  const types = useMemo(() => [...new Set((papers.data ?? []).map((p) => p.type).filter(Boolean))].sort(), [papers.data])
  const shown = useMemo(() => {
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return (papers.data ?? []).filter((p) => (!type || p.type === type)
      && words.every((w) => `${p.id} ${p.title} ${p.venue} ${p.year ?? ""}`.toLowerCase().includes(w)))
  }, [papers.data, text, type])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Papers" description="Every paper is made up: code plans the numbers, a model writes the text around them."
        actions={<CorpusPicker value={corpus?.id ?? ""} corpora={all} onChange={pick} />} />
      {corpora.isError ? <ErrorState error={corpora.error} onRetry={() => void corpora.refetch()} />
        : corpora.isSuccess && !corpus ? (
          <EmptyState title="No corpus found" description="The older corpus is not on this disk (nothing under data/dataset/). The papers of the current collections are on the Collections page.">
            <Link to="/collections" className="text-sm text-primary hover:underline">Open Collections</Link>
          </EmptyState>
        )
        : (
          <Card size="sm">
            <CardHeader className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-56 flex-1">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input className="h-8 pl-8" type="search" placeholder="Filter by id, title, venue or year" aria-label="Filter papers"
                  value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <NativeSelect size="sm" aria-label="Paper type" value={type} onChange={(e) => setType(e.target.value)}>
                <NativeSelectOption value="">All types</NativeSelectOption>
                {types.map((t) => <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>)}
              </NativeSelect>
              <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {papers.data ? `${shown.length} of ${papers.data.length}` : ""}
              </span>
            </CardHeader>
            <CardContent>
              {papers.isError ? <ErrorState error={papers.error} onRetry={() => void papers.refetch()} />
                : !papers.data ? <TableSkeleton rows={10} />
                : shown.length === 0 ? <EmptyState title="No paper matches" description="Change the filter to see papers." />
                : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-16">Id</TableHead>
                        <TableHead>Title</TableHead>
                        <TableHead className="w-32">Type</TableHead>
                        <TableHead className="w-16">Year</TableHead>
                        <TableHead className="hidden w-52 lg:table-cell">Venue</TableHead>
                        <TableHead className="w-28 text-right" title="Numbers the generator planted in this paper">Planted numbers</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shown.map((p) => (
                        <TableRow key={p.id} className="cursor-pointer" onClick={() => void navigate(paperLink(corpus!.id, p.id))}>
                          <TableCell className="font-mono text-xs text-muted-foreground">{p.id}</TableCell>
                          <TableCell className="max-w-0 whitespace-normal">
                            <Link to={paperLink(corpus!.id, p.id)} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                              {p.title}
                            </Link>
                          </TableCell>
                          <TableCell>{p.type ? <Badge variant="secondary">{p.type}</Badge> : <span className="text-muted-foreground">-</span>}</TableCell>
                          <TableCell className="tabular-nums">{p.year ?? "-"}</TableCell>
                          <TableCell className="hidden whitespace-normal text-muted-foreground lg:table-cell">{p.venue || "-"}</TableCell>
                          <TableCell className="text-right tabular-nums">{p.facts}</TableCell>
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
