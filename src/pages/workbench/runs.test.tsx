/** The Workbench run and evaluation panes render a fixture run: the seven steps, the paper drawer, the scores.
 * MSW fails any request without a handler (src/test/hooks.ts), so a call to a removed endpoint shows up here. */
import { fireEvent, screen, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { routes } from "@/app/routes"
import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

const T = { timeout: 15_000 }
const FIRST = { timeout: 40_000 }   // the first render loads the lazy route
const PAPER = "# Brenoxalin trial\n\nAt week 24, 20 mg lowered HbA1c by 0.57 percentage points.\n"
const quote = "20 mg lowered HbA1c by 0.57 percentage points"
const qs = PAPER.indexOf(quote)
const spec = { qid: "Q-med-01", question: "How much does brenoxalin 20 mg lower HbA1c?", type: "lookup",
  subjects: [{ label: "brenoxalin", synonyms: [], known: false }], comparator: null,
  measure: { label: "HbA1c", synonyms: ["A1C"], known: true }, fixed: { dose: "20 mg" },
  open_points: [{ id: "time_point", question: "Which time point do you mean?", choice: "all", source: "card" }],
  columns: ["time_point"], dialogue: [], locked: true }
const hit = { paper: "P-med-01", sources: ["regex", "terms"], screen: "yes", screen_reason: "Reports HbA1c for brenoxalin.",
  passages: [{ start: qs, end: qs + quote.length, text: quote, kind: "text", columns: ["time_point"], role: "value",
    section: "Results", subjects: ["brenoxalin"] }], details: { regex: { brenoxalin: 3 }, terms: { "glycated hemoglobin": 1 }, agent: [] } }
const row = (over: object) => ({ paper: "P-med-01", subject: "brenoxalin", measure: "HbA1c", time_point: "24 wk",
  dose: "20 mg", patient_group: null, std: { value: "-0.57", unit: "https://w3id.org/evqa/seed#PercentagePoint", decimals: 2 },
  raw: "0.57 percentage points", quote, quote_start: qs, quote_end: qs + quote.length, quote_ok: true, note: "", dropped: null, ...over })
const answer = { qid: "Q-med-01", type: "lookup", columns: ["time_point"], sentence: "Brenoxalin 20 mg lowered HbA1c by 0.57 pp.",
  table: [{ cells: { time_point: "24 wk" }, value: "-0.57", unit: "pp", rows: [0] }], groups: [], not_reported: false }
const fact = (id: string, blame: string, l2: boolean) => ({ id, paper: "P-med-01", l0: true, l1: true, l2, in_answer: blame === "none", blame })
const qscore = (b1: string) => ({ qid: "Q-med-01", type: "lookup", missing_files: [], facts: [fact("R-med-01-02", "none", true), fact("R-med-01-03", b1, false)],
  l0: 1, l1: 1, l2: { recall: 0.5, precision: 1 }, l3: { score: 0.67, exact: false }, advisor: { score: 0.8, checks: 5, mismatches: ["fixed dose"] },
  blame: { L0: 0, find: 0, extract: 1, answer: 0, none: 1 } })
const nrscore = { qid: "Q-med-11", type: "near_miss", answerable: false, missing_files: [], facts: [], l0: null, l1: null,
  l2: { recall: null, precision: null }, l3: { score: 0, exact: false, hallucination: true, near_miss_trap: true },
  advisor: { score: 1, checks: 4, mismatches: [] }, blame: { L0: 0, find: 0, extract: 0, answer: 0, none: 0 } }
const evalOf = (run_id: string, name: string, closed: boolean, b1: string) => ({ run_id, config_name: name, closed_book: closed,
  unknown_questions: [], questions: { "Q-med-01": qscore(b1), "Q-med-11": nrscore },
  totals: { questions: 2, facts: 2, l0: 1, l1: 1, l2_recall: 0.5, l2_precision: 1, l3: 0.67, l3_exact: 0, advisor: 0.9,
    blame: { L0: 0, find: 0, extract: 1, answer: 0, none: 1 },
    not_reported: { questions: 1, accuracy: 0, hallucination: 1, near_miss_trap: 1, near_miss_questions: 1 },
    per_type: { lookup: { questions: 1, l3: 0.67, exact: 0 }, near_miss: { questions: 1, l3: 0, exact: 0, hallucination: 1 } } } })
const run = { run_id: "slice1-aaa", config: { name: "slice1", domain: "webis", split: "practice", closed_book: false, questions: ["Q-med-01", "Q-med-02"] },
  questions: { "Q-med-01": { spec, find: [hit], rows: [row({}), row({ subject: "veloranide", dropped: "other subject" })], answer } },
  events: [{ ts: 1, qid: "Q-med-01", step: "spec", kind: "end", data: { seconds: 0.2, count: 1, llm: { requests: 6, cache_hits: 2 } } },
    { ts: 2, qid: "Q-med-02", step: "spec", kind: "end", data: { llm: { requests: 99 } } }],
  eval: evalOf("slice1-aaa", "slice1", false, "extract") }
const closed = { run_id: "closed-bbb", config: { name: "closed", closed_book: true }, questions: {}, events: [],
  eval: evalOf("closed-bbb", "closed", true, "find") }

// a PaperQA2 baseline run: find + answer text + claims, no structured L2/L3/advisor (null = does not apply)
const bfact = { ...fact("R-med-01-02", "none", false), l2: null }
const bscore = { qid: "Q-med-01", type: "lookup", missing_files: [], facts: [bfact], l0: 1, l1: 1, l1_paper: 1,
  l2: { recall: null, precision: null }, l3: { score: null, exact: false }, advisor: { score: null, checks: 0, mismatches: ["n/a: baseline run"] },
  l3_text: { score: 0.75, exact: false, claims: 1 }, blame: { L0: 0, find: 0, extract: 0, answer: 0, none: 1, unscored: 0 } }
const baseline = { run_id: "practice-pqa-rag-ddd", config: { name: "practice-pqa-rag", domain: "webis", system: "paperqa2-rag",
  questions: ["Q-med-01"] }, events: [],
  questions: { "Q-med-01": { spec: null, answer: null, rows: [], find: [{ ...hit, sources: ["paperqa2"] }],
    answer_text: { qid: "Q-med-01", system: "paperqa2-rag", text: "At week 24, brenoxalin 20 mg lowered HbA1c by 0.57 pp (P-med-01).",
      cannot_answer: false, citations: ["P-med-01"], tokens: { prompt: 900, completion: 100 }, seconds: 4.2 },
    claims: { qid: "Q-med-01", text_sha256: "x", model: "qwen:orch-model",
      claims: [{ value_text: "lowered by 0.57 pp", subject: "brenoxalin", measure: "HbA1c", time_point: "week 24", dose: "20 mg", paper: "P-med-01" }],
      dropped: [{ claim: { value_text: "about half a point" }, why: "no number in the quote" }] } } },
  eval: { run_id: "practice-pqa-rag-ddd", config_name: "practice-pqa-rag", system: "paperqa2-rag", unknown_questions: [],
    questions: { "Q-med-01": bscore },
    totals: { questions: 1, facts: 1, l0: 1, l1: 1, l1_paper: 1, l2_recall: null, l2_precision: null, l3: null, l3_exact: 0,
      advisor: null, l3_text: 0.75, l3_text_exact: 0, blame: { L0: 0, find: 0, extract: 0, answer: 0, none: 1, unscored: 0 },
      per_type: { lookup: { questions: 1, l3: null, exact: 0, l3_text: 0.75 } } } } }

function mockApi() {
  server.use(
    http.get("/api/evqa/runs", () => HttpResponse.json([
      { run_id: "slice1-aaa", name: "slice1", domain: "webis", closed_book: false, mtime: 2, has_eval: true },
      { run_id: "closed-bbb", name: "closed", domain: "webis", closed_book: true, mtime: 1, has_eval: true },
      { run_id: "practice-pqa-rag-ddd", name: "practice-pqa-rag", domain: "webis", system: "paperqa2-rag", closed_book: false,
        mtime: -1, has_eval: true }])),
    http.get("/api/evqa/runs/practice-pqa-rag-ddd", () => HttpResponse.json(baseline)),
    http.get("/api/evqa/runs/slice1-aaa", () => HttpResponse.json(run)),
    http.get("/api/evqa/runs/closed-bbb", () => HttpResponse.json(closed)),
    http.get("/api/evqa/ask/questions/webis", () => HttpResponse.json([{ qid: "Q-med-01", question: spec.question,
      split: "practice", has_gold: true, intent_card: [{ point: "time_point", answer: "Every time point." }] }])),
    http.get("/api/evqa/papers/webis/P-med-01", () => HttpResponse.json({ id: "P-med-01", title: "Brenoxalin trial",
      text: PAPER })),
  )
}

describe("workbench run and evaluation panes", () => {
  it("shows the seven steps of a question and opens the paper at a quote", async () => {
    mockApi()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Run" }, FIRST))
    expect(await screen.findByText("Every time point.", undefined, T)).toBeInTheDocument()
    expect(screen.getByText("closed book")).toBeInTheDocument()
    expect(screen.getByText("not known")).toBeInTheDocument()
    expect(screen.getByText("screen: yes")).toBeInTheDocument()
    expect(screen.getByText("Reports HbA1c for brenoxalin.")).toBeInTheDocument()
    expect(screen.getByText("dropped: other subject")).toBeInTheDocument()
    expect(screen.getByText("Brenoxalin 20 mg lowered HbA1c by 0.57 pp.")).toBeInTheDocument()
    expect(screen.getByText(/6 LLM calls \(2 from cache\)/)).toBeInTheDocument()
    expect(screen.getByRole("table", { name: "True facts of Q-med-01" })).toBeInTheDocument()
    expect(screen.getByText("not started")).toBeInTheDocument()   // Q-med-02 has no folder yet

    fireEvent.click(screen.getAllByRole("button", { name: /“20 mg lowered HbA1c/ })[0])
    const article = await screen.findByRole("article", { name: "Paper P-med-01" }, T)
    const marks = Array.from(article.querySelectorAll("mark")).map((m) => m.textContent)
    expect(marks).toEqual([quote])
  }, 60_000)

  it("shows totals, blame and facts, compares two runs, and jumps to the run pane", async () => {
    mockApi()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Evaluation" }, FIRST))
    const totals = await screen.findByRole("table", { name: "Totals" }, T)
    expect(within(totals).getByText("L2 read (recall)")).toBeInTheDocument()
    expect(screen.getByRole("figure", { name: "Facts lost per step" })).toBeInTheDocument()
    expect(screen.getByText("Advisor: fixed dose")).toBeInTheDocument()
    const facts = screen.getByRole("table", { name: "True facts of Q-med-01" })
    expect(within(facts).getByText("lost at Extract")).toBeInTheDocument()
    const types = screen.getByRole("table", { name: "Scores per question type" })
    expect(within(types).getByText("near_miss")).toBeInTheDocument()
    expect(within(types).getByText("close, but not there")).toBeInTheDocument()
    expect(within(screen.getByRole("region", { name: "Not in the papers" })).getByText("used a close but wrong fact"))
      .toBeInTheDocument()
    expect(screen.getAllByText("made up a value").some((el) => el.dataset.variant === "destructive")).toBe(true)
    expect(screen.queryByRole("table", { name: "True facts of Q-med-11" })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Compare with"), { target: { value: "closed-bbb" } })
    expect(await screen.findByText("closed (closed book)", undefined, T)).toBeInTheDocument()
    expect(within(screen.getByRole("table", { name: "True facts of Q-med-01" })).getByText("lost at Find")).toBeInTheDocument()

    fireEvent.click(within(facts).getByRole("button", { name: "R-med-01-03" }))
    expect(await screen.findByText("Every time point.", undefined, T)).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Run" })).toHaveAttribute("aria-selected", "true")
  }, 60_000)

  it("shows a baseline run as question, what it read, answer text and claims", async () => {
    mockApi()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Run" }, FIRST))
    expect(await screen.findByText("Every time point.", undefined, T)).toBeInTheDocument()
    fireEvent.click(screen.getByText("practice-pqa-rag-ddd"))
    expect(await screen.findByText(/lowered HbA1c by 0.57 pp \(P-med-01\)/, undefined, T)).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Step 2: What it read: papers and passages" })).toBeInTheDocument()
    expect(screen.queryByRole("group", { name: /Spec: what exactly is asked/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole("table", { name: "Claims" })).getByText("lowered by 0.57 pp")).toBeInTheDocument()
    expect(screen.getByText(/no number in the quote/)).toBeInTheDocument()
    expect(screen.getByText("1000 tokens · 4.2 s")).toBeInTheDocument()
    const facts = screen.getByRole("table", { name: "True facts of Q-med-01" })
    expect(within(facts).getByLabelText("L2: does not apply")).toBeInTheDocument()
    // a cited paper opens whole, with nothing marked and no warning
    fireEvent.click(screen.getByTitle("Open P-med-01 (webis)"))
    const article = await screen.findByRole("article", { name: "Paper P-med-01" }, T)
    expect(within(article).getByRole("heading", { name: "Brenoxalin trial" })).toBeInTheDocument()
    expect(article.querySelectorAll("mark")).toHaveLength(0)
    expect(screen.queryByText(/The place in the paper is not known/)).not.toBeInTheDocument()
  }, 60_000)

  it("scores a baseline run on L3 text, with the structured scores shown as —", async () => {
    mockApi()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Evaluation" }, FIRST))
    await screen.findByRole("table", { name: "Totals" }, T)
    fireEvent.change(screen.getByLabelText("Compare with"), { target: { value: "practice-pqa-rag-ddd" } })
    const totals = screen.getByRole("table", { name: "Totals" })
    expect(await within(totals).findByText("paperqa2-rag", undefined, T)).toBeInTheDocument()
    const textRow = within(totals).getByText("Answer score (L3 text)").closest("tr")!
    expect(within(textRow).getByText("0.75")).toBeInTheDocument()
    const l3Row = within(totals).getByText("L3 answer").closest("tr")!
    expect(within(l3Row).getByText("—")).toBeInTheDocument()
  }, 60_000)
})

// ---- a benchmark domain: runs scored on the answer text only (eval.json totals + eval_text.json per question)
const tq = (qid: string, type: string, score: number, exact: boolean, targets: object[], more: object = {}) => ({
  qid, type, answerable: true, facts: [], question: `Question text of ${qid}?`,
  l3_text: { score, exact, claims: 2, recall: score, precision: score }, targets, ...more })
const benchEval = (run_id: string, score: number) => ({ run_id, domain: "webis", system: "evqa", text_only: true,
  totals: { l3_text: score, l3_text_exact: 1, questions: 3, text_not_reported: { questions: 1, accuracy: 1, hallucination: 0 },
    per_type: { lookup: { questions: 1, l3_text: 1, exact: 1 }, best: { questions: 1, l3_text: 0, exact: 0 },
      absent: { questions: 1, l3_text: 1, exact: 1 } } },
  questions: {
    "Q-benchl-01": tq("Q-benchl-01", "lookup", 1, true, [{ id: "R-law-10-18", truth: "94 EUR thousand", found: true }]),
    "Q-benchl-11": tq("Q-benchl-11", "best", 0, false, [{ id: "R-law-31-06", truth: "Zothopar v. Bramotrer: 22 pages", found: false }]),
    "Q-benchl-29": tq("Q-benchl-29", "absent", 1, true, [], { answerable: false }) } })
const benchRun = { run_id: "bench4h-law-ours-aaa", config: { name: "bench4h-law-ours", domain: "webis", split: "test", mode: "benchmark" },
  questions: { "Q-benchl-01": { spec: { ...spec, qid: "Q-benchl-01" }, find: [], rows: [], answer: null,
    events: [{ ts: 1, qid: "Q-benchl-01", step: "spec", kind: "end", data: { llm: { requests: 8, cache_hits: 5 } } },
      { ts: 2, qid: "Q-benchl-01", step: "spec", kind: "info", data: { skipped: true, file: "spec.json" } }] },
    "Q-benchl-11": { spec: null, find: [], rows: [], answer: null, events: [] },
    "Q-benchl-29": { spec: null, find: [], rows: [], answer: null, events: [] } },
  events: [], eval: benchEval("bench4h-law-ours-aaa", 0.34) }
const benchRuns = [
  { run_id: "ask-webis-1-zzz", name: "ask-webis-1", domain: "webis", split: "test", system: "evqa", label: "ours",
    kind: "ask", closed_book: false, mtime: 99, has_eval: false, score: null },
  { run_id: "bench4h-law-pqa-rag-bbb", name: "bench4h-law-pqa-rag", domain: "webis", split: "test", system: "paperqa2-rag",
    label: "pqa-rag", kind: "bench", closed_book: false, mtime: 50, has_eval: true, score: 0.32 },
  { run_id: "bench4h-law-ours-aaa", name: "bench4h-law-ours", domain: "webis", split: "test", system: "evqa", label: "ours",
    kind: "bench", closed_book: false, mtime: 40, has_eval: true, score: 0.34 },
  { run_id: "bench4h-llm-ours-ccc", name: "bench4h-llm-ours", domain: "bench_llm", split: "test", system: "evqa", label: "ours",
    kind: "bench", closed_book: false, mtime: 60, has_eval: true, score: 0.08 }]

function mockBench() {
  server.use(
    http.get("/api/evqa/runs", () => HttpResponse.json(benchRuns)),
    http.get("/api/evqa/runs/bench4h-law-ours-aaa", () => HttpResponse.json(benchRun)),
    http.get("/api/evqa/runs/bench4h-llm-ours-ccc", () => HttpResponse.json({ ...benchRun, run_id: "bench4h-llm-ours-ccc",
      config: { ...benchRun.config, domain: "bench_llm" }, eval: null })),
    http.get("/api/evqa/runs/bench4h-law-pqa-rag-bbb", () => HttpResponse.json({ ...benchRun, run_id: "bench4h-law-pqa-rag-bbb",
      config: { ...benchRun.config, system: "paperqa2-rag" }, eval: { ...benchEval("bench4h-law-pqa-rag-bbb", 0.32), system: "paperqa2-rag" } })),
    http.get("/api/evqa/ask/questions/:domain", () => HttpResponse.json([])),
  )
}

describe("workbench on a benchmark domain", () => {
  it("opens the domain's own benchmark run, with a mark per question and the true values", async () => {
    mockBench()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Run" }, FIRST))
    // the default is our system's benchmark run of webis: not the newer Ask run, not the bench_llm run
    const values = await screen.findByRole("table", { name: "True values of Q-benchl-01" }, T)
    expect(within(values).getByText("94 EUR thousand")).toBeInTheDocument()
    expect(within(values).getByText("yes")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Our system.*score 34%/ })).toHaveAttribute("aria-current", "true")
    expect(screen.getByRole("button", { name: /PaperQA2 search.*score 32%/ })).toBeInTheDocument()
    expect(screen.queryByText("bench4h-llm-ours-ccc")).not.toBeInTheDocument()
    expect(screen.getByText(/right, answer score 1/)).toBeInTheDocument()
    expect(screen.getByText(/8 LLM calls \(5 from cache\)/)).toBeInTheDocument()        // the question's own events
    expect(screen.getByText(/1 later “already done, skipped” lines are left out/)).toBeInTheDocument()
    expect(screen.queryByRole("table", { name: /True facts of/ })).not.toBeInTheDocument()

    const list = screen.getByRole("group", { name: "Show questions" })
    fireEvent.click(within(list).getByRole("button", { name: "wrong (1)" }))
    expect(screen.getByRole("button", { name: /Q-benchl-11.*best.*wrong/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Q-benchl-29/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "show all domains (4)" }))     // older runs of other domains
    fireEvent.click(await screen.findByText("bench4h-llm-ours-ccc", undefined, T))
    expect(await screen.findByText(/This question has no score yet|This run has no score yet/, undefined, T)).toBeInTheDocument()
    expect(screen.getByText(/evqa eval runs\/evqa\/bench4h-llm-ours-ccc --text/)).toBeInTheDocument()
  }, 60_000)

  it("shows only the scores a text-scored run has, and one row per question", async () => {
    mockBench()
    renderRoutes(routes, "/workbench")
    fireEvent.click(await screen.findByRole("tab", { name: "Evaluation" }, FIRST))
    const totals = await screen.findByRole("table", { name: "Totals" }, T)
    expect(within(totals).getByText("Answer score (L3 text)")).toBeInTheDocument()
    expect(within(totals).getByText("0.34")).toBeInTheDocument()
    expect(within(totals).getByText("Our system")).toBeInTheDocument()
    expect(within(totals).getByText("3 · 1")).toBeInTheDocument()                         // questions · fully right
    expect(within(totals).queryByText("L2 read (recall)")).not.toBeInTheDocument()
    expect(within(totals).queryByText("—")).not.toBeInTheDocument()
    expect(screen.queryByRole("figure", { name: "Facts lost per step" })).not.toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Question map of Our system" })).toHaveTextContent("2 right · 0 partly right · 1 wrong")
    const types = screen.getByRole("table", { name: "Scores per question type" })
    expect(within(types).queryByText("L3")).not.toBeInTheDocument()
    expect(within(types).getByText("1 of 1", { selector: "tr:first-of-type td" })).toBeInTheDocument()

    const rows = screen.getByRole("table", { name: "Score per question" })
    expect(within(rows).getByText("Question text of Q-benchl-11?")).toBeInTheDocument()
    expect(within(rows).getByText("said not reported")).toBeInTheDocument()
    expect(within(rows).getByText("0 of 1")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Compare with"), { target: { value: "bench4h-law-pqa-rag-bbb" } })
    expect(await within(totals).findByText("PaperQA2 search", undefined, T)).toBeInTheDocument()
    expect(within(rows).getAllByText(/^(right|wrong) [01]\.00$/).length).toBe(3)          // the other run's column
    fireEvent.click(within(rows).getByRole("button", { name: "Q-benchl-11" }))
    expect(await screen.findByRole("table", { name: "True values of Q-benchl-11" }, T)).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Run" })).toHaveAttribute("aria-selected", "true")
  }, 60_000)
})
