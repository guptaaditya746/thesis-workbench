/** The pages of the current system against a made-up backend (MSW): collections, one collection with its gold, evaluation. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { beforeAll, describe, expect, it } from "vitest"

import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

import { routes } from "./routes"

const T = { timeout: 15_000 }
const WIN = "The passage model wins on long texts."
const AGAIN = "A later study repeats the result."
const PAPER_A = `# Paper A \u{1f600}\n\n## Abstract\n\n${WIN} The cause is not known.\n`
const PAPER_B = `# Paper B\n\n${AGAIN}\n`
/** where a quote sits, counted the way the backend counts (code points, not UTF-16 units) */
const at = (text: string, quote: string) => {
  const start = [...text.slice(0, text.indexOf(quote))].length
  return { quote, start, end: start + [...quote].length }
}
const ROW = { stage: null, failed_stage: null, error: null, model: "claude-haiku-5-5", seconds: 900, review_queue: 0, rejected: 0 }
const COLLECTIONS = [
  { ...ROW, id: "dev_qpp_002", status: "failed", failed_stage: "integrity", error: "StageError: integrity", idea: "Why query performance prediction fails",
    papers: 0, questions: null, has_gold: false },
  { ...ROW, id: "heldout_H03", status: "ok", idea: "Does authorship verification capture writing style?", papers: 2, questions: 2, has_gold: true },
  { ...ROW, id: "heldout_H09", status: "in_progress", stage: "papers", model: null, idea: "Large-scale web indexing", papers: 0, questions: null, has_gold: false },
]
const QUESTIONS = [{ id: "Q01", question: "Which model wins on long texts?" }, { id: "Q02", question: "Was the result repeated?" }]
const COLLECTION = { ...COLLECTIONS[1], questions: QUESTIONS,
  papers: [{ id: "PaperA", file: "paper_a.md", title: "Paper A", text: PAPER_A }, { id: "PaperB", file: "paper_b.md", title: "Paper B", text: PAPER_B }] }
const GOLD = { collection: "heldout_H03", private: true, note: "Private evaluation material.", questions: [{
  id: "Q01", category: "claim_verification", reference_answer: "The passage model, on long texts.", verdict: null, min_papers: 1,
  required_propositions: [{ id: "AP1", text: "The passage model is ahead on long texts.", evidence_sets: [["E001"], ["E003"]] }],
  essential_qualifications: [{ text: "Only one later study repeated it.", evidence_sets: [["E002"]] }],
  optional_context: [], unjustified_conclusions: ["The passage model always wins."], flags: ["gold_repaired"] }],
  evidence: {
    E001: { id: "E001", paper: "PaperA", section: "Abstract", ...at(PAPER_A, WIN), ok: true },
    E002: { id: "E002", paper: "PaperB", section: "", ...at(PAPER_B, AGAIN), ok: true },
    E003: { id: "E003", paper: "PaperB", section: "Results", quote: "moved text", start: 3, end: 13, ok: false },
  } }
const N_ARM = { id: "N", family: "N", variant: "", answers: 18, scored: true, format: "kgbench", report: "heldout_eval/practice/N.score.json",
  questions: 19, answer_scorable: 18, paper_scorable: 19, retrieval_scorable: 19, paper_pass: 12, complete_evidence: 5, median_find_recall: 0.5,
  mean_claim_coverage: 0.61, mean_caveat_coverage: 0.4, answers_with_contradiction: 1, answers_with_listed_overclaim: 0, rubric_complete: 7 }
const PQA_ARM = { id: "PaperQA2", family: "PaperQA2", variant: "", answers: 19, scored: false, format: null, report: null }
const SCORE = { format: "kgbench", scorable: true, paper_pass: true, find_recall: 0.5, complete_evidence: false, unneeded_papers: [], find_note: null,
  claim_coverage: 1, caveat_coverage: 0, contradiction: false, overclaim: false, rubric_complete: false,
  claims: [{ text: "The passage model is ahead on long texts.", entailment: true, contradiction: false }],
  caveats: [{ text: "Only one later study repeated it.", entailment: false, contradiction: false }],
  overclaims: [{ text: "The passage model always wins.", entailment: false, contradiction: false }] }
const EVALUATION = { collection: "heldout_H03", private: true, note: "", questions: 2, runs: [{ id: "practice", own_questions: true, arms: [N_ARM, PQA_ARM],
  questions: [
    { id: "Q01", question: QUESTIONS[0].question, arms: {
      N: { answer: "The passage model wins.", status: "answered", error: null, seconds: 9.4, score: SCORE },
      PaperQA2: { answer: "It wins on long texts (chunk 2).", status: null, error: null, seconds: 120, score: null } } },
    { id: "Q02", question: QUESTIONS[1].question, arms: {
      N: { answer: null, status: "error", error: "TimeoutError", seconds: null, score: { format: "kgbench", scorable: false } } } },
  ] }] }

describe("kgbench pages", () => {
  beforeAll(async () => {
    await Promise.all([import("@/pages/collections/CollectionsPage"), import("@/pages/collections/CollectionPage"),
      import("@/pages/evaluation/EvaluationPage"), import("@/pages/evaluation/CollectionEvaluationPage")])
  }, 180_000)

  it("opens on the collections with status, idea and counts, also for a run that is not finished", async () => {
    server.use(http.get("/api/kgbench/collections", () => HttpResponse.json(COLLECTIONS)))
    const { router } = renderRoutes(routes, "/")
    const done = (await screen.findByRole("link", { name: "heldout_H03" }, T)).closest("tr")!
    expect(router.state.location.pathname).toBe("/collections")
    expect(within(screen.getByRole("navigation", { name: "Pages" })).getByRole("link", { name: "Collections" })).toHaveAttribute("aria-current", "page")
    expect(within(done).getByRole("link", { name: "heldout_H03" })).toHaveAttribute("href", "/collections/heldout_H03")
    expect(done).toHaveTextContent("Ready")
    expect(done).toHaveTextContent("Does authorship verification capture writing style?")
    expect(within(done).getAllByRole("cell").slice(3, 5).map((c) => c.textContent)).toEqual(["2", "2"])
    expect(within(done).getByRole("link", { name: "Evaluation of heldout_H03" })).toHaveAttribute("href", "/evaluation/heldout_H03")
    const making = screen.getByRole("link", { name: "heldout_H09" }).closest("tr")!
    expect(making).toHaveTextContent("Being made")
    expect(making).toHaveTextContent("so far: papers written")
    expect(making).toHaveTextContent("not yet")
    expect(screen.getByRole("link", { name: "dev_qpp_002" }).closest("tr")).toHaveTextContent('Failedat step "integrity"')

    fireEvent.change(screen.getByRole("searchbox", { name: "Filter collections" }), { target: { value: "authorship" } })
    expect(screen.getByText("1 of 3")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "heldout_H09" })).toBeNull()
  }, 60_000)

  it("shows a collection: papers, questions, the private gold, and the gold evidence marked in the paper text", async () => {
    server.use(
      http.get("/api/kgbench/collections/heldout_H03", () => HttpResponse.json(COLLECTION)),
      http.get("/api/kgbench/collections/heldout_H03/gold", () => HttpResponse.json(GOLD)),
    )
    const { router } = renderRoutes(routes, "/collections/heldout_H03")
    const gold = await screen.findByLabelText("Gold of Q01", undefined, T)
    await within(gold).findByText("The passage model, on long texts.")
    expect(within(gold).getByRole("note", { name: "Private evaluation material" })).toHaveTextContent("No answering system ever sees them")
    expect(within(gold).getByRole("region", { name: "Required points" })).toHaveTextContent("The passage model is ahead on long texts.")
    expect(within(gold).getByRole("region", { name: "Needed caveats" })).toHaveTextContent("Only one later study repeated it.")
    expect(gold).toHaveTextContent("The passage model always wins.")
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Paper A1", "Paper B1"])

    // the offsets come from Python: the emoji in the title must not shift the mark
    const paperA = screen.getByRole("article", { name: "Paper A: Paper A" })
    await waitFor(() => expect(paperA.querySelector('mark[data-kind="required"]')).toHaveTextContent(WIN))
    expect(paperA.querySelectorAll("mark")).toHaveLength(1)
    expect(within(gold).getByRole("button", { name: "Show evidence E003 in Paper B" })).toBeDisabled()     // its text moved

    fireEvent.click(within(gold).getByRole("button", { name: "Show evidence E002 in Paper B" }))
    const paperB = await screen.findByRole("article", { name: "Paper B: Paper B" })
    await waitFor(() => expect(paperB.querySelector('mark[data-kind="caveat"]')).toHaveAttribute("data-active"))
    expect(paperB.querySelector('mark[data-kind="caveat"]')).toHaveTextContent(AGAIN)
    expect(router.state.location.search).toBe("?paper=PaperB&e=E002")

    fireEvent.click(screen.getByRole("checkbox", { name: /Highlight the gold evidence/ }))
    await waitFor(() => expect(paperB.querySelector("mark")).toBeNull())

    fireEvent.click(within(screen.getByRole("list", { name: "Questions" })).getByRole("button", { name: /Q02/ }))
    expect(await screen.findByLabelText("Gold of Q02")).toHaveTextContent("The gold file has no entry for this question.")
  }, 60_000)

  it("shows what exists of a collection that is still being made, and asks for no gold", async () => {
    let asked = 0
    server.use(
      http.get("/api/kgbench/collections/heldout_H09", () => HttpResponse.json({ ...COLLECTIONS[2], papers: [], questions: [] })),
      http.get("/api/kgbench/collections/heldout_H09/gold", () => { asked++; return HttpResponse.json({ detail: "no gold yet" }, { status: 404 }) }),
    )
    renderRoutes(routes, "/collections/heldout_H09")
    expect(await screen.findByText("No papers yet", undefined, T)).toBeInTheDocument()
    expect(screen.getByText("Being made")).toBeInTheDocument()
    expect(screen.getByText("Not written yet.")).toBeInTheDocument()
    expect(asked).toBe(0)
  }, 60_000)

  it("lists the evaluation of every collection: totals, per system lines, and not run yet", async () => {
    server.use(http.get("/api/kgbench/evaluation", () => HttpResponse.json([
      { id: "heldout_H03", status: "ok", idea: "", questions: 19, runs: [{ id: "practice", own_questions: true, arms: [N_ARM, PQA_ARM] }] },
      { id: "heldout_H09", status: "in_progress", idea: "", questions: null, runs: [] },
    ])))
    renderRoutes(routes, "/evaluation")
    const totals = await screen.findByLabelText("Totals", undefined, T)
    const total = within(totals).getAllByRole("row")[1]
    expect(within(total).getAllByRole("cell").map((c) => c.textContent)).toEqual(["practice", "7 of 19 complete (1 collection)", "not scored yet"])
    const row = screen.getByRole("link", { name: "heldout_H03" }).closest("tr")!
    expect(row).toHaveTextContent("practice: 7 of 19 complete")
    expect(row).toHaveTextContent("practice: 19 answers, not scored yet")
    expect(within(row).getByRole("link", { name: "heldout_H03" })).toHaveAttribute("href", "/evaluation/heldout_H03")
    const none = screen.getByRole("link", { name: "heldout_H09" }).closest("tr")!
    expect(within(none).getAllByText("not run yet")).toHaveLength(2)
    expect(screen.getByRole("note", { name: "Private evaluation material" })).toBeInTheDocument()
  }, 60_000)

  it("shows both systems' answers to a question side by side with the scorer's results", async () => {
    server.use(
      http.get("/api/kgbench/collections/heldout_H03/evaluation", () => HttpResponse.json(EVALUATION)),
      http.get("/api/kgbench/collections/heldout_H03/gold", () => HttpResponse.json(GOLD)),
    )
    renderRoutes(routes, "/evaluation/heldout_H03")
    const n = await screen.findByLabelText("Summary of N", undefined, T)
    expect(n).toHaveTextContent("7 of 19 answers complete (rubric complete)")
    expect(n).toHaveTextContent("Paper pass12 of 19")
    expect(n).toHaveTextContent("Find (middle value)50%")
    expect(screen.getByLabelText("Summary of PaperQA2")).toHaveTextContent("19 of 2 answers written. Not scored yet.")
    expect(screen.getByRole("note", { name: "Private evaluation material" })).toBeInTheDocument()
    expect(await screen.findByRole("region", { name: "Gold reference answer" })).toHaveTextContent("The passage model, on long texts.")

    const left = screen.getByRole("region", { name: "Answer of N" })
    expect(left).toHaveTextContent("The passage model wins.")
    expect(left).toHaveTextContent("partly")
    const results = within(left).getByLabelText("Scorer results")
    for (const text of ["Paper passyes", "Find50%", "Claim coverage1 of 1", "Caveat coverage0 of 1", "Rubric completeno"]) expect(results).toHaveTextContent(text)
    expect(within(left).getByText("covered")).toBeInTheDocument()
    expect(within(left).getByText("not covered")).toBeInTheDocument()
    const right = screen.getByRole("region", { name: "Answer of PaperQA2" })
    expect(right).toHaveTextContent("It wins on long texts (chunk 2).")
    expect(right).toHaveTextContent("Not scored yet.")
    expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(within(screen.getByRole("list", { name: "Questions" })).getByRole("button", { name: /Q02/ }))
    await waitFor(() => expect(screen.getByRole("region", { name: "Answer of N" })).toHaveTextContent("No answer. TimeoutError"))
    expect(screen.getByRole("region", { name: "Answer of PaperQA2" })).toHaveTextContent("Not run yet for this question.")
  }, 60_000)

  it("shows the claims of N with the passages they cite, and the open questions", async () => {
    const claimed = { ...EVALUATION, runs: [{ ...EVALUATION.runs[0], questions: [{ ...EVALUATION.runs[0].questions[0], arms: { N: {
      ...EVALUATION.runs[0].questions[0].arms.N,
      claims: [{ id: "C1", text: "The passage model leads on long texts.", type: "reported", cites: [
        { evidence_id: "E7", paper: "PaperA", start: 40, end: 76, start_line: 5, end_line: 6, quote: WIN }] }],
      unresolved: ["Is the result repeated on short texts?"] } } }] }] }
    server.use(
      http.get("/api/kgbench/collections/heldout_H03/evaluation", () => HttpResponse.json(claimed)),
      http.get("/api/kgbench/collections/heldout_H03/gold", () => HttpResponse.json(GOLD)),
    )
    renderRoutes(routes, "/evaluation/heldout_H03")
    const left = await screen.findByRole("region", { name: "Answer of N" }, T)
    const claims = await within(left).findByLabelText("Claims and sources")
    expect(claims).toHaveTextContent("The passage model leads on long texts.")
    expect(claims).toHaveTextContent("reported")
    expect(claims).toHaveTextContent("PaperA · lines 5–6 · chars 40–76")
    expect(claims).toHaveTextContent(WIN)
    expect(within(left).getByLabelText("Open questions")).toHaveTextContent("Is the result repeated on short texts?")
  }, 60_000)

  it("says not run yet when a collection has no answer or score files", async () => {
    server.use(
      http.get("/api/kgbench/collections/heldout_H09/evaluation", () => HttpResponse.json({ collection: "heldout_H09", private: true, note: "", questions: 0, runs: [] })),
      http.get("/api/kgbench/collections/heldout_H09/gold", () => HttpResponse.json({ detail: "collection 'heldout_H09' has no gold yet" }, { status: 404 })),
    )
    renderRoutes(routes, "/evaluation/heldout_H09")
    expect(await screen.findByText("Not run yet", undefined, T)).toBeInTheDocument()
    for (const name of ["N", "PaperQA2"]) expect(screen.getByLabelText(`Summary of ${name}`)).toHaveTextContent("Not run yet: no answer files for this collection.")
  }, 60_000)
})
