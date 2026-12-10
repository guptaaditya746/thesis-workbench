/** The scorer's outcomes (experiments/research-eval/score.py) grouped the way docs/evaluation.md reports them. */
export interface OutcomeGroup { key: string; label: string; short: string; hint: string; outcomes: string[]; tone: string }

export const GROUPS: OutcomeGroup[] = [
  { key: "fsc", label: "Right and supported", short: "right", hint: "Right answer, and the cited characters hold the gold fact (fsc)",
    outcomes: ["fsc"], tone: "bg-status-good/15 text-foreground" },
  { key: "unsupported", label: "Right, not supported", short: "no proof", hint: "Right answer, but the citation does not hold the gold fact",
    outcomes: ["right_unsupported", "right_unflagged"], tone: "bg-status-warning/25 text-foreground" },
  { key: "wrong", label: "Wrong", short: "wrong", hint: "Wrong answer, or a value where the papers have none",
    outcomes: ["wrong", "wrong+q", "unsupported"], tone: "bg-status-critical/15 text-foreground" },
  { key: "abstained", label: "Abstained", short: "abstained", hint: "Said the papers do not report it",
    outcomes: ["abstained", "abstained_ok"], tone: "bg-muted text-muted-foreground" },
  { key: "gave_up", label: "Gave up", short: "gave up", hint: "Ran out of steps or failed its own checks",
    outcomes: ["gave_up"], tone: "bg-muted text-muted-foreground" },
  { key: "error", label: "Error", short: "error", hint: "The system crashed on this question", outcomes: ["error"], tone: "bg-status-serious/20 text-foreground" },
]

export const groupOf = (outcome: string) => GROUPS.find((g) => g.outcomes.includes(outcome))
export const countOf = (outcomes: Record<string, number>, g: OutcomeGroup) => g.outcomes.reduce((n, o) => n + (outcomes[o] ?? 0), 0)

/** What each system (arm) is, from docs/evaluation.md. */
export const ARMS: Record<string, string> = {
  N: "Research agent with checked computing (the system under test)",
  F: "Same agent, answers in its own words with cited evidence",
  S: "One-call version of F",
  N1: "One-call version of N",
  "A-own": "Simple answerer: one search, one answer call, code checks",
  L: "Older compiler-lite system",
}
