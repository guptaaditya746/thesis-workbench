/** The status of a collection in plain words, and the note that marks gold as private. Shared by the Collections and Evaluation pages. */
import { CircleAlertIcon, CircleCheckIcon, CircleHelpIcon, LoaderCircleIcon, LockIcon, type LucideIcon, TriangleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"

import type { CollectionStatus } from "@/api/kgbench"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface StatusLook { label: string; hint: string; icon: LucideIcon; tone: string }

const STATUS: Record<CollectionStatus, StatusLook> = {
  ok: { label: "Ready", hint: "All papers, questions and gold are written and passed the final check.", icon: CircleCheckIcon,
    tone: "bg-status-good/15" },
  development_only: { label: "Development only", hint: "A paper still has a serious mistake. Fine for trying things out, not for a test.",
    icon: TriangleAlertIcon, tone: "bg-status-warning/25" },
  insufficient_questions: { label: "Too few questions", hint: "Fewer than 8 questions passed the checks.", icon: TriangleAlertIcon,
    tone: "bg-status-warning/25" },
  integrity_failed: { label: "Failed final check", hint: "The final check found a problem, so this collection is not a verified benchmark.",
    icon: CircleAlertIcon, tone: "bg-status-critical/15" },
  failed: { label: "Failed", hint: "The generator stopped with an error before the collection was finished.", icon: CircleAlertIcon,
    tone: "bg-status-critical/15" },
  in_progress: { label: "Being made", hint: "The generator has not finished this collection yet. Some parts are still missing.",
    icon: LoaderCircleIcon, tone: "bg-muted" },
  unknown: { label: "No status", hint: "This folder has no status file.", icon: CircleHelpIcon, tone: "bg-muted" },
}

/** The generator's steps (generate.py), as a person would name them. */
const STAGE: Record<string, string> = {
  world: "content planned", briefs: "paper outlines built", papers: "papers written", integrity: "papers checked",
  qf_candidates: "questions written", qf_gold: "gold written", validated: "questions checked",
}
const stageLabel = (stage: string) => STAGE[stage] ?? stage

export function StatusBadge({ status, stage, failedStage }: { status: CollectionStatus; stage?: string | null; failedStage?: string | null }) {
  const look = STATUS[status] ?? STATUS.unknown
  const Icon = look.icon
  const extra = status === "in_progress" && stage ? `so far: ${stageLabel(stage)}`
    : status === "failed" && failedStage ? `at step "${failedStage}"` : ""
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <Badge variant="outline" title={look.hint} className={cn("border-transparent text-foreground", look.tone)}>
        <Icon aria-hidden />{look.label}
      </Badge>
      {extra && <span className="text-xs text-muted-foreground">{extra}</span>}
    </span>
  )
}

/** Gold, evidence and scores are private evaluation material: say so wherever they are on screen. */
export function PrivateNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <Alert role="note" aria-label="Private evaluation material" className={cn("border-status-warning-fg/40 bg-status-warning/10", className)}>
      <LockIcon />
      <AlertTitle>Private evaluation material</AlertTitle>
      <AlertDescription>
        {children ?? "The gold answers and their evidence are shown only in this inspection tool. No answering system ever sees them."}
      </AlertDescription>
    </Alert>
  )
}
