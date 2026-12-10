/** The app through its routes: the frame, and each page against a made-up backend (MSW). */
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { beforeAll, describe, expect, it } from "vitest"

import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

import { routes } from "./routes"

const T = { timeout: 15_000 }
const TEXT = ["# Quillrank", "", "Quillrank reaches 0.512 on Ved-Legal.", "", "| System | nDCG@10 |", "|---|---|", "| BM25 | 0.372 |",
  "| Quillrank | 0.512 |", ""].join("\n")
const CELL = TEXT.lastIndexOf("0.512")
const FACT = { id: "F1", kind: "result", about: "Quillrank", measure: "nDCG@10", on: "Ved-Legal", setting: { params: "default" },
  value: "0.512", shown: "0.512", table: "P21/T1", spans: [[CELL, CELL + 5]] }
const CORPORA = [{ id: "webis100", papers: 2, has_facts: true, question_sets: ["dev", "test"] }]
const PAPERS = [
  { id: "P21", title: "Quillrank: Re-Ranking for Legal Search", type: "method", year: 2022, venue: "SIGIR", facts: 1 },
  { id: "P22", title: "A Shared Task on Patent Search", type: "resource", year: 2023, venue: "CLEF", facts: 0 },
]
const QUESTIONS = [
  { qid: "t01", question: "What nDCG@10 does Quillrank reach on Ved-Legal?", type: "lookup", family: "authored_lookup", kind: "value",
    tests: "table cell; paper not named", answer: "0.512", value: null, values: null, steps: null, reason: null, scope: null,
    derived_by: "code", facts: [{ ...FACT, paper: "P21", role: "answer" }] },
  { qid: "t02", question: "What MAP does Quillrank reach on Tal-Forum?", type: "lookup", family: "authored_lookup", kind: "abstain",
    tests: "never reported", answer: null, value: null, values: null, steps: null, reason: "measure_not_reported", scope: null,
    derived_by: "code", facts: [] },
]
const ARM = (fsc: number, wrong: number) => ({ outcomes: { fsc, wrong, "wrong+q": 1 }, cost: { calls: 10, tin: 12_000, tout: 900 },
  median_seconds: 41.6, tags: {}, pool_shown: "1/1", by_family: { authored_lookup: { fsc, wrong: wrong + 1 } } })
const SCORES = { run: "run1", questions: 2, arms: { N: ARM(1, 0), F: ARM(2, 0) }, markdown: "# Scores: run1\n",
  per_question: [{ qid: "t01", family: "authored_lookup", arms: { N: { outcome: "fsc", text: "lookup: 0.512", calls: 2 },
    F: { outcome: "wrong+q", text: "lookup: 0.4", calls: 3 } } }] }

function library() {
  server.use(
    http.get("/api/library/corpora", () => HttpResponse.json(CORPORA)),
    http.get("/api/library/webis100/papers", () => HttpResponse.json(PAPERS)),
    http.get("/api/library/webis100/papers/P21", () => HttpResponse.json({ ...PAPERS[0], authors: ["Lena Garbers"], text: TEXT, facts: [FACT] })),
    http.get("/api/library/webis100/questions", () => HttpResponse.json([
      { set: "dev", questions: 1, types: { best: 1 } }, { set: "test", questions: 2, types: { lookup: 2 } }])),
    http.get("/api/library/webis100/questions/test", () => HttpResponse.json(QUESTIONS)),
    http.get("/api/library/scores/run1", () => HttpResponse.json(SCORES)),
  )
}

describe("app", () => {
  // The pages load lazily; the charts page pulls in recharts, which takes a while to import from a slow disk.
  beforeAll(async () => {
    await Promise.all([import("@/pages/papers/PapersPage"), import("@/pages/papers/PaperPage"), import("@/pages/questions/QuestionsPage"),
      import("@/pages/ask/AskPage"), import("@/pages/scores/ScoresPage"), import("@/pages/new-papers/NewPapersPage")])
  }, 180_000)

  it("shows the papers of the older corpus inside the frame, and filters them", async () => {
    library()
    const { router } = renderRoutes(routes, "/papers")
    const nav = await screen.findByRole("navigation", { name: "Pages" }, T)
    for (const name of ["Collections", "Evaluation", "Ask", "Papers", "Questions", "Scores", "New papers"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument()
    }
    expect(await screen.findByRole("link", { name: PAPERS[0].title }, T)).toHaveAttribute("href", "/papers/webis100/P21")
    expect(router.state.location.pathname).toBe("/papers")
    expect(within(nav).getByRole("link", { name: "Papers" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByText("2 of 2")).toBeInTheDocument()

    fireEvent.change(screen.getByRole("searchbox", { name: "Filter papers" }), { target: { value: "patent" } })
    expect(screen.getByText("1 of 2")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: PAPERS[0].title })).toBeNull()
    expect(screen.queryByText(/story|workbench/i)).toBeNull()
  }, 60_000)

  it("shows a paper with its table and planted numbers, and the span an answer cites", async () => {
    library()
    const prose = TEXT.indexOf("0.512")
    renderRoutes(routes, `/papers/webis100/P21?at=${prose}-${prose + 5}&label=P21/p1%231`)
    const article = await screen.findByRole("article", { name: "Paper P21" }, T)
    expect(within(article).getByRole("table")).toBeInTheDocument()
    const fact = article.querySelector('mark[data-kind="fact"]')!
    expect(fact).toHaveTextContent("0.512")
    expect(fact.closest("td")).not.toBeNull()
    const cited = article.querySelector('mark[data-kind="cited"]')!
    expect(cited).toHaveTextContent("0.512")
    expect(cited).toHaveAttribute("data-active")
    expect(cited.closest("p")).toHaveTextContent("Quillrank reaches 0.512 on Ved-Legal.")
    expect(screen.getByText("Cited passage P21/p1#1")).toBeInTheDocument()

    fireEvent.click(within(screen.getByRole("list", { name: "Planted numbers" })).getByRole("button", { name: /Quillrank/ }))
    expect(await screen.findByLabelText("Number F1")).toHaveTextContent("P21/T1")
    await waitFor(() => expect(fact).toHaveAttribute("data-active"))
  }, 60_000)

  it("lists a question set with its answer keys and links each deciding fact to the paper", async () => {
    library()
    renderRoutes(routes, "/questions")
    const key = await screen.findByLabelText("Answer key of t01", undefined, T)
    expect(screen.getByRole("tab", { name: /test/ })).toHaveAttribute("aria-selected", "true")
    expect(within(key).getByText("table cell; paper not named")).toBeInTheDocument()
    expect(within(key).getByRole("link", { name: "Open F1 in paper P21" })).toHaveAttribute("href", "/papers/webis100/P21?fact=F1")

    fireEvent.click(screen.getByRole("button", { name: QUESTIONS[1].question }))
    const second = await screen.findByLabelText("Answer key of t02")
    expect(second).toHaveTextContent("Not reported.")
    expect(second).toHaveTextContent("measure not reported")
  }, 60_000)

  it("asks the agent, then shows the answer, its evidence with a link into the paper, and the steps", async () => {
    const other: string[] = []
    let polls = 0
    const result = {
      status: "answered", qualified: false, sentence: "11 [stated in the text; P41/p12#2].", values: ["11"], names: [""],
      evidence: [{ ref: "P41/p12#2", paper: "P41", start: 5703, end: 5705 }], turns: 2, seconds: 61.2,
      result: { used: [{ ref: "P41/p12#2", paper: "P41", obj: "P41/p12", shown: "11", start: 5703, end: 5705 }],
        checks: [{ check: "ids exist", ok: true, detail: "" }] },
      trace: [{ turn: 1, note: "Reading the paragraph in full.", calls: [{ call: { tool: "read", id: "P41/p12" }, result: "[P41/p12] Judgments ..." }] }],
      cost: { total: { calls: 2 } },
    }
    server.use(
      http.all("/api/library/*", ({ request }) => { other.push(request.url); return HttpResponse.json([]) }),
      http.all("/api/evqa/*", ({ request }) => { other.push(request.url); return HttpResponse.json([]) }),
      http.get("/api/research/corpus", () => HttpResponse.json({ corpus: "webis100", papers: 100 })),
      http.post("/api/research/ask", async ({ request }) => {
        expect(await request.json()).toEqual({ question: "How many assessors judged the pool?" })
        return HttpResponse.json({ id: "20261209-101500-abc123" })
      }),
      http.get("/api/research/ask/20261209-101500-abc123", () => {
        const base = { id: "20261209-101500-abc123", question: "How many assessors judged the pool?", seconds: 3 }
        return HttpResponse.json(polls++ === 0 ? { ...base, status: "running" } : { ...base, status: "done", result })
      }),
    )
    const { router } = renderRoutes(routes, "/ask")
    const box = await screen.findByLabelText("Your question", undefined, T)
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled()
    fireEvent.change(box, { target: { value: "How many assessors judged the pool?" } })
    fireEvent.click(screen.getByRole("button", { name: "Ask" }))
    expect(await screen.findByText(/The agent is working/)).toBeInTheDocument()

    const answer = await screen.findByLabelText("Answer", undefined, T)
    expect(answer).toHaveTextContent("11 [stated in the text; P41/p12#2].")
    expect(answer).toHaveTextContent("Answered")
    expect(router.state.location.search).toBe("?job=20261209-101500-abc123")
    expect(screen.getByRole("link", { name: "Open P41/p12#2 in paper P41" }))
      .toHaveAttribute("href", "/papers/webis100/P41?at=5703-5705&label=P41%2Fp12%232")

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Steps/ }), { button: 0 })
    expect(await screen.findByText("Reading the paragraph in full.")).toBeInTheDocument()
    expect(other).toEqual([])            // the Ask page never reads the corpus truth
  }, 60_000)

  it("shows the scores as a table, best system first", async () => {
    library()
    renderRoutes(routes, "/scores")
    const table = await screen.findByRole("table", undefined, T)
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows.map((r) => within(r).getAllByRole("cell")[0].textContent?.slice(0, 1))).toEqual(["F", "N"])
    const n = within(rows[1]).getAllByRole("cell").map((c) => c.textContent)
    expect(n.slice(1)).toEqual(["1", "0", "1", "0", "0", "0", "10", "12k / 900", "42"])
    expect(screen.getByRole("img", { name: /F 2, N 1/ })).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Per question" }), { button: 0 })
    const cell = await screen.findByTitle("wrong+q: lookup: 0.4")
    expect(cell).toHaveTextContent("wrong")
  }, 60_000)

  it("says plainly that the older corpus is missing, instead of loading forever or showing an error", async () => {
    server.use(
      http.get("/api/library/corpora", () => HttpResponse.json([])),
      http.get("/api/library/scores/run1", () => HttpResponse.json({ detail: "no scores for run 'run1'" }, { status: 404 })),
      http.get("/api/research/corpus", () => HttpResponse.json({ corpus: "webis100", papers: 0 })),
    )
    const papers = renderRoutes(routes, "/papers")
    expect(await screen.findByText("No corpus found", undefined, T)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Collections" })).toHaveAttribute("href", "/collections")
    papers.unmount()

    const questions = renderRoutes(routes, "/questions")
    expect(await screen.findByText("No corpus found", undefined, T)).toBeInTheDocument()
    questions.unmount()

    const scores = renderRoutes(routes, "/scores")
    expect(await screen.findByText("No scores here", undefined, T)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Evaluation" })).toHaveAttribute("href", "/evaluation")
    expect(screen.queryByRole("alert")).toBeNull()
    scores.unmount()

    renderRoutes(routes, "/ask")
    expect(await screen.findByText("The agent has no papers to read", undefined, T)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "How many assessors judged the pool?" } })
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled()
  }, 60_000)

  it("says so when the address is unknown", async () => {
    renderRoutes(routes, "/story/map")
    expect(await screen.findByText("No such page", undefined, T)).toBeInTheDocument()
  })
})
