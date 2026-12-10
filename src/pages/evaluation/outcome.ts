/** How one answer did, in one word, and the wording of an arm's totals. Used by both Evaluation pages. */
import type { Arm, SystemAnswer } from "@/api/kgbench"

export interface Outcome { key: "none" | "no_answer" | "unscored" | "complete" | "partly" | "missed" | "right" | "wrong"; label: string; hint: string; tone: string }

const OUTCOMES: Record<Outcome["key"], Omit<Outcome, "key">> = {
  none: { label: "not run yet", hint: "This system has no answer file for this question.", tone: "bg-transparent text-muted-foreground border-dashed border-border" },
  no_answer: { label: "no answer", hint: "The system gave no answer (an error, or it ran out of time).", tone: "bg-status-serious/20" },
  unscored: { label: "not scored yet", hint: "There is an answer, but no score report for it yet.", tone: "bg-muted" },
  complete: { label: "complete", hint: "Rubric complete: every required point and needed caveat is in the answer, nothing contradicts the gold and no listed wrong conclusion is drawn.", tone: "bg-status-good/15" },
  partly: { label: "partly", hint: "Some required points or caveats are covered, but the rubric is not complete.", tone: "bg-status-warning/25" },
  missed: { label: "missed", hint: "No required point of the gold is covered by the answer.", tone: "bg-status-critical/15" },
  right: { label: "right", hint: "The answer matches the gold value.", tone: "bg-status-good/15" },
  wrong: { label: "wrong", hint: "The answer does not match the gold value.", tone: "bg-status-critical/15" },
}

export function outcomeOf(a: SystemAnswer | undefined): Outcome {
  const pick = (key: Outcome["key"]): Outcome => ({ key, ...OUTCOMES[key] })
  if (!a) return pick("none")
  const s = a.score
  if (s?.format === "numbers") return pick(s.right ? "right" : "wrong")
  if (a.answer === null || (s && !s.scorable)) return pick("no_answer")
  if (!s) return pick("unscored")
  if (s.rubric_complete) return pick("complete")
  return pick((s.claim_coverage ?? 0) > 0 || (s.caveat_coverage ?? 0) > 0 ? "partly" : "missed")
}

export const percent = (x: number | null | undefined) => (x === null || x === undefined ? "-" : `${Math.round(x * 100)}%`)

/** The totals of one system in one evaluation, as one short line. */
export function armLine(arm: Arm | undefined): string {
  if (!arm) return "not run yet"
  if (!arm.scored) return `${arm.answers} ${arm.answers === 1 ? "answer" : "answers"}, not scored yet`
  if (arm.format === "numbers") return `${arm.right ?? 0} of ${arm.questions ?? arm.answers} right`
  return `${arm.rubric_complete ?? 0} of ${arm.questions ?? arm.answers} complete`
}

/** What each system is. */
export const SYSTEMS: Record<string, string> = {
  N: "The research agent of this thesis: searches the papers, reads passages and tables, cites what it used.",
  PaperQA2: "The baseline: an open-source paper question answering agent, run on the same papers and questions.",
}
