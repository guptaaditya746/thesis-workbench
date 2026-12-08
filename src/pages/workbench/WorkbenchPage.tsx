/** The Workbench: Run · Evaluation · Ask · Papers (mockup https://claude.ai/artifact/7rXgofLwWtzYNfgbqtvdMo).
 * A link may open a pane and a run: /workbench?pane=eval&run=<run_id>. */
import { useState } from "react"
import { useSearchParams } from "react-router"

import { PageHeader } from "@/components/layout/PageHeader"
import { cn } from "@/lib/utils"

import { AskPane } from "./AskPane"
import { EvalPane } from "./EvalPane"
import { PaperPane } from "./PaperPane"
import { RunPane } from "./RunPane"

/** The one corpus: ~20 made-up Webis-style IR papers (data/dataset/webis). A run still names its own domain. */
const DOMAIN = "webis"

const PANES = [
  { id: "run", label: "Run" },
  { id: "eval", label: "Evaluation" },
  { id: "ask", label: "Ask" },
  { id: "paper", label: "Papers" },
] as const

export default function WorkbenchPage() {
  const [params] = useSearchParams()
  const [pane, setPane] = useState<string>(() => PANES.find((p) => p.id === params.get("pane"))?.id ?? "run")
  const [runId, setRunId] = useState(() => params.get("run") ?? "")
  const [qid, setQid] = useState("")
  const pick = (r: string, q: string) => { setRunId(r); setQid(q) }
  return (
    <div className="space-y-4">
      <PageHeader title="Workbench" description="Made-up papers with a known truth: each run step by step, its score, and the papers." />
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Workbench panes">
        {PANES.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={pane === p.id} onClick={() => setPane(p.id)}
            className={cn("min-h-11 rounded-md border px-4 text-sm",
              pane === p.id ? "border-primary bg-primary/10 font-semibold" : "hover:bg-muted")}>
            {p.label}
          </button>
        ))}
      </div>
      {pane === "run" && <RunPane domain={DOMAIN} runId={runId} qid={qid} onPick={pick} />}
      {pane === "eval" && <EvalPane domain={DOMAIN} runId={runId} onRun={(r) => pick(r, "")}
        onOpen={(r, q) => { pick(r, q); setPane("run") }} />}
      {pane === "ask" && <AskPane domain={DOMAIN} onOpenRun={(r, q) => { pick(r, q); setPane("run") }} />}
      {pane === "paper" && <PaperPane domain={DOMAIN} />}
    </div>
  )
}
