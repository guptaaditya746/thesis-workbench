/**
 * Workbench "Papers" pane. Read-only. Left: the domain's written papers (GET /api/evqa/papers/{domain}). Right: the
 * picked paper.md as a page (GET /api/evqa/papers/{domain}/{paper}). The paper drawer of the Run and Ask panes uses
 * the same renderer (MarkedPaper) to mark a quote or a passage.
 */
import { type ComponentProps, useState } from "react"
import Markdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { usePaper, usePaperList } from "@/api/evqaPapers"
import { CardsSkeleton, ErrorState } from "@/components/states"
import { cn } from "@/lib/utils"

/** A marked place in paper.md: [start, end) in Unicode code points, with a hover title. */
export type Mark = { start: number; end: number; title: string }

const MARK_STYLE = "bg-violet-500/25 ring-1 ring-violet-600/60"

/** paper.md with each mark turned into a link `[raw](#evqa-mark-N)`; the link renderer draws it as a highlight.
 *  Offsets from the backend count Unicode code points, so the text is cut as an array of code points. */
function markedMarkdown(text: string, marks: Mark[]): string {
  const chars = Array.from(text)
  let out = ""
  let pos = 0
  marks.forEach((m, i) => {
    if (m.start < pos) return
    out += chars.slice(pos, m.start).join("") + `[${chars.slice(m.start, m.end).join("")}](#evqa-mark-${i})`
    pos = m.end
  })
  return out + chars.slice(pos).join("")
}

const BASE: Components = {
  h1: (p) => <h1 className="mb-3 text-xl font-semibold" {...p} />,
  h2: (p) => <h2 className="mt-5 mb-2 text-lg font-semibold" {...p} />,
  h3: (p) => <h3 className="mt-4 mb-2 font-semibold" {...p} />,
  p: (p) => <p className="my-2 leading-relaxed" {...p} />,
  ul: (p) => <ul className="my-2 list-disc pl-6" {...p} />,
  ol: (p) => <ol className="my-2 list-decimal pl-6" {...p} />,
  table: (p) => <div className="my-3 overflow-x-auto"><table className="text-sm" {...p} /></div>,
  th: (p) => <th className="border bg-muted/50 px-2 py-1 text-left font-medium" {...p} />,
  td: (p) => <td className="border px-2 py-1" {...p} />,
  code: (p) => <code className="rounded bg-muted px-1 text-xs" {...p} />,
}

export function MarkedPaper({ text, marks = [] }: { text: string; marks?: Mark[] }) {
  const components: Components = {
    ...BASE,
    a: ({ href, children, ...rest }: ComponentProps<"a">) => {
      const n = href?.startsWith("#evqa-mark-") ? Number(href.slice("#evqa-mark-".length)) : NaN
      const m = marks[n]
      if (!m) return <a href={href} className="underline" {...rest}>{children}</a>
      return <mark id={`evqa-mark-${n}`} title={m.title} className={cn("rounded px-0.5 text-foreground", MARK_STYLE)}>{children}</mark>
    },
  }
  return <Markdown remarkPlugins={[remarkGfm]} components={components}>{markedMarkdown(text, marks)}</Markdown>
}

function PaperView({ domain, id }: { domain: string; id: string }) {
  const q = usePaper(domain, id)
  if (q.isPending) return <CardsSkeleton count={1} />
  if (q.isError) return <ErrorState error={q.error} />
  return (
    <article aria-label={`Paper ${q.data.id}`} className="min-w-0 rounded-md border p-4 text-sm">
      <MarkedPaper text={q.data.text} />
    </article>
  )
}

export function PaperPane({ domain }: { domain: string }) {
  const list = usePaperList(domain)
  const [picked, setPicked] = useState("")
  if (list.isPending) return <CardsSkeleton count={2} />
  if (list.isError) return <ErrorState error={list.error} />
  const current = picked || list.data[0]?.id || ""
  if (!current) return <p className="rounded-md border border-dashed p-3 text-sm">No papers yet for <span
    className="font-mono">{domain}</span>.</p>
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_1fr]">
      <div className="space-y-2">
        <h2 className="text-base font-semibold">Papers ({list.data.length})</h2>
        {list.data.map((p) => (
          <button key={p.id} type="button" onClick={() => setPicked(p.id)} aria-current={p.id === current ? "true" : undefined}
            className={cn("min-h-11 w-full space-y-1 rounded-md border p-2 text-left text-sm",
              p.id === current ? "border-primary bg-primary/5" : "hover:bg-muted")}>
            <span className="block font-mono text-xs">{p.id}</span>
            <span className="block">{p.title}</span>
          </button>
        ))}
      </div>
      <div className="min-w-0"><PaperView domain={domain} id={current} /></div>
    </div>
  )
}
