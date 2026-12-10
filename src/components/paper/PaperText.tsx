/**
 * The paper viewer: paper.md as a page, with marks.
 *
 * Give it the paper text and a list of marks {start, end, kind, id} (JavaScript offsets). Every mark is drawn as
 * `<mark data-id data-kind>`; the look of a kind comes from `kinds` (see MARK_KINDS), so two kinds on the same
 * words show both (one is a fill, the other an underline). A click on a mark calls `onMarkClick(id, ids)`.
 * Raw HTML tables (rowspan / colspan) are kept by rehype-raw. Images named in a paper do not exist: a quiet
 * placeholder stands in.
 */
import { ImageOffIcon } from "lucide-react"
import {
  type ComponentProps, createContext, type KeyboardEvent, type MouseEvent, type ReactNode, useContext, useEffect, useLayoutEffect,
  useMemo, useRef,
} from "react"
import Markdown, { type Components } from "react-markdown"
import rehypeRaw from "rehype-raw"
import remarkGfm from "remark-gfm"

import { cn } from "@/lib/utils"

import { MARK_KINDS, type MarkKind } from "./kinds"
import { insertMarks, type PaperMark, rehypeMarks, renderedMarks } from "./marks"

interface MarkContext {
  marks: readonly PaperMark[]
  kinds: Record<string, MarkKind>
  activeId: string | null
  clickable: boolean
}
const Ctx = createContext<MarkContext>({ marks: [], kinds: MARK_KINDS, activeId: null, clickable: false })

type WithNode<T extends keyof React.JSX.IntrinsicElements> = ComponentProps<T> & { node?: unknown }
const numbers = (value: unknown) => String(value ?? "").split(" ").filter(Boolean).map(Number)

function MarkPiece({ node: _node, children, ...rest }: WithNode<"mark"> & { "data-n"?: string; "data-kind"?: string }) {
  const { marks, kinds, activeId, clickable } = useContext(Ctx)
  const mine = numbers(rest["data-n"]).map((n) => marks[n]).filter(Boolean)
  const active = activeId !== null && mine.some((m) => m.id === activeId)
  const title = [...new Set(mine.map((m) => kinds[m.kind]?.label ?? m.kind))].join(" + ")
  return (
    <mark {...rest} title={title} data-active={active || undefined}
      {...(clickable ? { role: "button", tabIndex: 0 } : {})}
      className={cn("rounded-[3px] bg-transparent px-0.5 text-foreground",
        (rest["data-kind"] ?? "").split(" ").map((k) => kinds[k]?.className),
        clickable && "cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring",
        active && "ring-2 ring-foreground/70")}>
      {children}
    </mark>
  )
}

function Figure({ alt, src }: WithNode<"img">) {
  return (
    <span role="img" aria-label={alt || "Figure"} data-figure-placeholder
      className="my-3 flex min-h-24 items-center justify-center gap-2 rounded-md border border-dashed bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
      <ImageOffIcon className="size-4 shrink-0" aria-hidden />
      <span>{alt || "Figure"}: the paper names this figure, no image exists{typeof src === "string" && src ? ` (${src})` : ""}.</span>
    </span>
  )
}

const strip = <T extends { node?: unknown }>({ node: _node, ...rest }: T) => rest

const COMPONENTS: Components = {
  h1: (p) => <h1 className="mb-3 text-2xl font-semibold leading-tight" {...strip(p)} />,
  h2: (p) => <h2 className="mt-6 mb-2 text-xl font-semibold" {...strip(p)} />,
  h3: (p) => <h3 className="mt-4 mb-2 text-lg font-semibold" {...strip(p)} />,
  p: (p) => <p className="my-2 leading-relaxed" {...strip(p)} />,
  ul: (p) => <ul className="my-2 list-disc pl-6" {...strip(p)} />,
  ol: (p) => <ol className="my-2 list-decimal pl-6" {...strip(p)} />,
  a: ({ node: _node, href, children }) => <a href={href} className="underline" target="_blank" rel="noreferrer">{children}</a>,
  table: (p) => <div className="my-3 overflow-x-auto"><table className="border-collapse text-[0.9em]" {...strip(p)} /></div>,
  th: (p) => <th className="border bg-muted/60 px-2 py-1 text-left font-medium" {...strip(p)} />,
  td: (p) => <td className="border px-2 py-1" {...strip(p)} />,
  code: (p) => <code className="rounded bg-muted px-1 text-[0.85em]" {...strip(p)} />,
  img: Figure,
  mark: MarkPiece,
}

export interface PaperTextProps {
  text: string
  /** keep this list stable (useMemo): a new list parses the paper again */
  marks?: readonly PaperMark[]
  kinds?: Record<string, MarkKind>
  activeId?: string | null
  /** scroll the first piece of the active mark into view when it changes */
  followActive?: boolean
  onMarkClick?: (id: string, ids: string[]) => void
  className?: string
}

const NONE: readonly PaperMark[] = []

export function PaperText({ text, marks = NONE, kinds = MARK_KINDS, activeId = null, followActive = false, onMarkClick,
  className }: PaperTextProps) {
  const root = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLParagraphElement>(null)
  const inserted = useMemo(() => insertMarks(text, marks), [text, marks])
  const page = useMemo(() => (
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, [rehypeMarks, { marks }]]} components={COMPONENTS}>
      {inserted.markdown}
    </Markdown>
  ), [inserted, marks])
  const context = useMemo(() => ({ marks, kinds, activeId, clickable: !!onMarkClick }), [marks, kinds, activeId, onMarkClick])

  // Count what is really on the page: a mark can have no place in the text (inside a link target), and Markdown
  // can drop the text itself (a cell beyond the last column of a broken table row is not drawn).
  useLayoutEffect(() => {
    const el = note.current
    if (!el || !root.current) return
    const lost = marks.length - renderedMarks(root.current).size
    el.hidden = lost <= 0
    el.dataset.lost = String(Math.max(0, lost))
    el.textContent = lost <= 0 ? "" : `${lost} marked ${lost === 1 ? "place is" : "places are"} not on the rendered page `
      + "(for example a table cell beyond the last column, which Markdown does not draw)."
  }, [page, marks])

  useEffect(() => {
    if (!followActive || activeId === null) return
    const el = root.current?.querySelector("mark[data-active]")
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "center" })
  }, [followActive, activeId, page])

  const pick = (target: EventTarget) => {
    const el = target instanceof Element ? target.closest("mark[data-n]") : null
    if (!el || !onMarkClick) return false
    const ids = [...new Set(numbers(el.getAttribute("data-n")).map((n) => marks[n]?.id).filter((id) => id !== undefined))]
    if (ids.length === 0) return false
    onMarkClick(ids[0], ids)
    return true
  }
  const onClick = (e: MouseEvent) => void pick(e.target)
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && pick(e.target)) e.preventDefault()
  }

  return (
    <Ctx.Provider value={context}>
      <div ref={root} className={cn("min-w-0 text-left", className)} onClick={onClick} onKeyDown={onKeyDown}>
        {page}
        <p ref={note} hidden className="mt-3 text-sm text-muted-foreground" />
      </div>
    </Ctx.Provider>
  )
}

/** The legend for the kinds on screen: a sample of each look (`sample`, a number unless the marks are passages) with its plain label. */
export function MarkLegend({ kinds, show, extra, sample = "0.42" }: { kinds?: Record<string, MarkKind>; show: string[]; extra?: ReactNode; sample?: string }) {
  const all = kinds ?? MARK_KINDS
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm" aria-label="Legend">
      {show.map((k) => (
        <li key={k} className="flex items-center gap-2">
          <span aria-hidden className={cn("rounded-[3px] px-1.5 text-xs", all[k]?.className)}>{sample}</span>
          <span>{all[k]?.label ?? k}</span>
        </li>
      ))}
      {extra}
    </ul>
  )
}
