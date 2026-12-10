/** How a kind of mark looks. Fills and underlines are kept apart so that two kinds can share the same words. */
export interface MarkKind {
  label: string
  className: string
}

export const MARK_KINDS: Record<string, MarkKind> = {
  fact: { label: "planted number", className: "bg-chart-1/15" },
  gold: { label: "answer key (gold)", className: "bg-status-warning/45" },
  pool: { label: "candidate the answer key compares", className: "bg-status-warning/15 outline outline-1 outline-status-warning-fg/50" },
  cited: { label: "cited by the agent", className: "underline decoration-primary decoration-[3px] underline-offset-[5px]" },
  considered: { label: "considered by the agent", className: "underline decoration-primary/50 decoration-dotted decoration-2 underline-offset-[5px]" },
}
