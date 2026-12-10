/** The Generate and Run systems pages against a made-up backend (MSW): the forms, what they send, and the progress views. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { beforeAll, describe, expect, it } from "vitest"

import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

import { routes } from "./routes"

const T = { timeout: 15_000 }
const IDEA = "Why do long texts hurt one search model?"
const OVERVIEW = { busy: null, defaults: { papers: 3, total_budget: 3_000_000 }, limits: { papers: [2, 6], total_budget: [200_000, 20_000_000], idea: 20_000 }, jobs: [] }
const stage = (id: string, label: string, state: string, seconds: number | null, preview: object = {}) => ({ id, label, state, seconds, preview })
const RUNNING = {
  id: "ui_20261210_101500", state: "running", status: null, started: 1, seconds: 400, idea: IDEA, papers: 3,
  tokens: { used: 412_345, calls: 9, cost_usd: 0.1, budget: 3_000_000 },
  stages: [
    stage("world", "Plan the content of the papers", "done", 315.1, { papers: [{ id: "PaperA", title: "Long Texts and One Vector", year: 2020, role: "first study" }],
      propositions: 73, designs: 3, measurements: 36, links: 3 }),
    stage("papers", "Write the papers", "running", 85, {}),
    stage("integrity", "Check and repair the papers", "waiting", null),
    stage("questions", "Write questions and gold answers", "waiting", null),
    stage("validation", "Check the questions, final audit", "waiting", null),
  ],
  error: null, audit: null, audit_failed: [], collection: null, started_here: true, can_cancel: true, log: ["world done"],
}
const DONE = { ...RUNNING, state: "done", status: "ok", seconds: 1291.6, can_cancel: false, audit: "pass", collection: "ui_20261210_101500",
  tokens: { used: 1_409_394, calls: 94, cost_usd: 0.4, budget: 3_000_000 },
  stages: [RUNNING.stages[0],
    stage("papers", "Write the papers", "done", 196.1, { papers: [{ id: "PaperA", title: "Long Texts and One Vector", words: 2199 }] }),
    stage("integrity", "Check and repair the papers", "done", 181.2, { papers: [{ id: "PaperA", issues: 8, left: 0 }] }),
    stage("questions", "Write questions and gold answers", "done", 429.9, { candidates: 28, with_gold: 22 }),
    stage("validation", "Check the questions, final audit", "done", 162.1, { kept: 20, rejected: 8, needs_review: 0, released: 20 })] }

const ROW = { stage: null, failed_stage: null, error: null, model: "claude-haiku-5-5", seconds: 900, review_queue: 0, rejected: 0, idea: "An idea", papers: 3, has_gold: true }
const COLLECTIONS = [
  { ...ROW, id: "heldout_H03", status: "ok", questions: 19 }, { ...ROW, id: "my_run", status: "development_only", questions: 2 },
  { ...ROW, id: "dev_qpp_002", status: "failed", questions: null }, { ...ROW, id: "being_made", status: "in_progress", questions: null },
]
const SYSTEMS = { busy: null, pqa: { available: true, slurm_job: "12195", reason: "" }, defaults: { parallel: 10, shards: 4 }, jobs: [] }
const cell = (state: string, more: object = {}) => ({ state, ...more })
const SYSTEMS_RUN = {
  id: "run_20261210_110000", state: "running", started: 1, seconds: 95, systems: ["N", "PaperQA2"], collections: [{ key: "C01", run: "my_run" }], picked: {},
  steps: [{ id: "library", state: "done", seconds: 4, error: null, note: null }, { id: "N", state: "running", seconds: 91, error: null, note: null },
    { id: "PaperQA2", state: "running", seconds: 91, error: null, note: null }, { id: "score", state: "waiting", seconds: null, error: null, note: null }],
  scored_on: null, can_cancel: true, log: [],
  totals: { questions: 2, systems: { N: { answered: 1, errors: 0, scored: 0, complete: 0, tokens: 10_000, seconds: 9.4 },
    PaperQA2: { answered: 0, errors: 0, scored: 0, complete: 0, tokens: 0, seconds: 0 } } },
  questions: [
    { qid: "C01_Q01", collection: "my_run", id: "Q01", question: "Which model wins on long texts?", systems: {
      N: cell("answered", { answer: "The passage model wins.", more: false, error: null, tokens: 10_000, seconds: 9.4 }), PaperQA2: cell("running") } },
    { qid: "C01_Q02", collection: "my_run", id: "Q02", question: "Was the result repeated?", systems: { N: cell("running"), PaperQA2: cell("queued") } },
  ],
}
const SYSTEMS_DONE = { ...SYSTEMS_RUN, state: "done", can_cancel: false, scored_on: "gpu",
  steps: SYSTEMS_RUN.steps.map((s) => ({ ...s, state: "done", seconds: 60 })),
  questions: [{ ...SYSTEMS_RUN.questions[0], systems: {
    N: cell("scored", { answer: "The passage model wins.", more: false, error: null, tokens: 10_000, seconds: 9.4,
      score: { rubric_complete: true, claim_coverage: 1, caveat_coverage: 1, paper_pass: true, find_recall: 1 } }),
    PaperQA2: cell("error", { answer: null, error: "TimeoutError", tokens: null, seconds: null }) } }, SYSTEMS_RUN.questions[1]] }

describe("job pages", () => {
  beforeAll(async () => {
    await Promise.all([import("@/pages/generate/GeneratePage"), import("@/pages/run/RunSystemsPage")])
  }, 180_000)

  it("starts a generation from an idea and shows its stages, tokens and previews while it works", async () => {
    let sent: unknown = null
    let polls = 0
    let cancelled = false
    server.use(
      http.get("/api/generate", () => HttpResponse.json(sent ? { ...OVERVIEW, busy: RUNNING.id } : OVERVIEW)),
      http.post("/api/generate", async ({ request }) => { sent = await request.json(); return HttpResponse.json({ id: RUNNING.id }) }),
      http.get(`/api/generate/${RUNNING.id}`, () => { polls++; return HttpResponse.json(RUNNING) }),
      http.post(`/api/generate/${RUNNING.id}/cancel`, () => { cancelled = true; return HttpResponse.json({ ...RUNNING, state: "cancelled", can_cancel: false }) }),
    )
    const { router } = renderRoutes(routes, "/generate")
    const box = await screen.findByLabelText("Research idea", undefined, T)
    const start = screen.getByRole("button", { name: "Start" })
    expect(start).toBeDisabled()
    await waitFor(() => expect(screen.getByLabelText("Token budget")).toHaveValue(3_000_000))
    expect(screen.getByLabelText("Papers")).toHaveValue(3)
    fireEvent.change(box, { target: { value: `  ${IDEA} ` } })
    fireEvent.change(screen.getByLabelText("Papers"), { target: { value: "9" } })
    expect(start).toBeDisabled()                                       // more papers than the generator takes
    fireEvent.change(screen.getByLabelText("Papers"), { target: { value: "4" } })
    fireEvent.click(start)

    const run = await screen.findByLabelText(`Run ${RUNNING.id}`, undefined, T)
    expect(sent).toEqual({ idea: IDEA, papers: 4, total_budget: 3_000_000 })
    expect(router.state.location.search).toBe(`?job=${RUNNING.id}`)
    expect(run).toHaveTextContent("Working")
    expect(within(run).getByLabelText("Totals")).toHaveTextContent("Time so far6 min 40 sTokens used412,345 of 3,000,000Model calls9")
    expect(within(run).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "14")
    const stages = within(within(run).getByRole("list", { name: "Stages" })).getAllByRole("listitem").filter((li) => li.getAttribute("aria-label")?.startsWith("Stage"))
    expect(stages.map((li) => li.getAttribute("aria-label"))).toEqual([
      "Stage 1: Plan the content of the papers, done", "Stage 2: Write the papers, working", "Stage 3: Check and repair the papers, waiting",
      "Stage 4: Write questions and gold answers, waiting", "Stage 5: Check the questions, final audit, waiting"])
    expect(stages[0]).toHaveTextContent("Paper A (2020): Long Texts and One Vector")
    expect(stages[0]).toHaveTextContent("73 statements, 3 study designs, 36 measured values, 3 links between papers")
    expect(stages[0]).toHaveTextContent("5 min 15 s")
    await waitFor(() => expect(start).toBeDisabled())                  // one at a time
    await waitFor(() => expect(polls).toBeGreaterThan(1), { timeout: 10_000 })      // it keeps asking while the run works

    fireEvent.click(within(run).getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.getByLabelText(`Run ${RUNNING.id}`)).toHaveTextContent("Cancelled"))
    expect(cancelled).toBe(true)
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull()
  }, 60_000)

  it("shows a finished generation with a link to its collection, and a busy generator", async () => {
    server.use(
      http.get("/api/generate", () => HttpResponse.json({ ...OVERVIEW, busy: "ui_other", jobs: [{ id: DONE.id, state: "ended", started: 1, idea: IDEA }] })),
      http.get(`/api/generate/${DONE.id}`, () => HttpResponse.json(DONE)),
    )
    renderRoutes(routes, `/generate?job=${DONE.id}`)
    const run = await screen.findByLabelText(`Run ${DONE.id}`, undefined, T)
    expect(run).toHaveTextContent("Finished")
    expect(within(run).getByRole("link", { name: /Open ui_20261210_101500 in Collections/ })).toHaveAttribute("href", "/collections/ui_20261210_101500")
    expect(run).toHaveTextContent("Paper A: 8 problems found, 0 left after repair")
    expect(run).toHaveTextContent("28 questions written")
    expect(run).toHaveTextContent("20 questions kept, 8 rejected, 0 set aside for a person to review")
    expect(run).toHaveTextContent("Final audit: passed")
    expect(run).toHaveTextContent("2,199 words")
    expect(await screen.findByRole("link", { name: "Watch it" })).toHaveAttribute("href", "/generate?job=ui_other")
    fireEvent.change(screen.getByLabelText("Research idea"), { target: { value: IDEA } })
    expect(screen.getByRole("button", { name: "Start" })).toBeDisabled()
    expect(within(screen.getByRole("list", { name: "Runs started here" })).getByRole("link", { name: DONE.id })).toHaveAttribute("href", `/generate?job=${DONE.id}`)
  }, 60_000)

  it("starts N and PaperQA2 on picked collections and questions, and shows each question as it is worked on", async () => {
    let sent: unknown = null
    let finished = false
    server.use(
      http.get("/api/systems", () => HttpResponse.json(SYSTEMS)),
      http.get("/api/kgbench/collections", () => HttpResponse.json(COLLECTIONS)),
      http.get("/api/kgbench/collections/my_run", () => HttpResponse.json({ ...COLLECTIONS[1], papers: [],
        questions: [{ id: "Q01", question: "Which model wins on long texts?" }, { id: "Q02", question: "Was the result repeated?" }] })),
      http.post("/api/systems/runs", async ({ request }) => { sent = await request.json(); return HttpResponse.json({ id: SYSTEMS_RUN.id }) }),
      http.get(`/api/systems/runs/${SYSTEMS_RUN.id}`, () => HttpResponse.json(finished ? SYSTEMS_DONE : SYSTEMS_RUN)),
    )
    const { client } = renderRoutes(routes, "/run")
    const list = await screen.findByRole("list", { name: "Collections" }, T)
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["heldout_H0319 questions", "my_run2 questions"])   // finished ones only
    const start = screen.getByRole("button", { name: "Start" })
    expect(start).toBeDisabled()
    fireEvent.click(within(list).getByRole("checkbox", { name: /my_run/ }))
    expect(screen.getByText("1 collection, 2 questions, 2 systems")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: "Only the ones I tick" }))
    expect(start).toBeDisabled()                                       // nothing ticked yet
    const questions = await screen.findByRole("list", { name: "Questions of my_run" })
    fireEvent.click(within(questions).getByRole("checkbox", { name: /Was the result repeated/ }))
    expect(screen.getByText("1 collection, 1 question, 2 systems")).toBeInTheDocument()
    fireEvent.click(start)

    const run = await screen.findByLabelText(`Run ${SYSTEMS_RUN.id}`, undefined, T)
    expect(sent).toEqual({ collections: ["my_run"], systems: ["N", "PaperQA2"], questions: { my_run: ["Q02"] } })
    expect(within(run).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual([
      "Copy the public papers and questions: done", "N answers: working", "PaperQA2 answers: working", "Score the answers: waiting"])
    expect(within(run).getByLabelText("Totals of N")).toHaveTextContent("1 of 2 answered · 0 scored10,000 tokens · 9 s of work")
    const first = within(run).getByLabelText("N on C01_Q01")
    expect(first).toHaveTextContent("answered")
    expect(first).toHaveTextContent("The passage model wins.")
    expect(within(run).getByLabelText("PaperQA2 on C01_Q01")).toHaveTextContent("working")
    expect(within(run).getByLabelText("PaperQA2 on C01_Q02")).toHaveTextContent("queued")
    expect(within(run).getByRole("button", { name: "Cancel" })).toBeInTheDocument()

    finished = true
    await client.invalidateQueries({ queryKey: ["systems", "run"] })
    await waitFor(() => expect(screen.getByLabelText("N on C01_Q01")).toHaveTextContent("scoredcomplete"))
    expect(screen.getByLabelText("PaperQA2 on C01_Q01")).toHaveTextContent("errorTimeoutError")
    expect(screen.getByRole("link", { name: "my_run" })).toHaveAttribute("href", `/evaluation/my_run?eval=${SYSTEMS_RUN.id}`)
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull()
  }, 60_000)

  it("switches PaperQA2 off when its GPU job is gone, and says so", async () => {
    let sent: unknown = null
    server.use(
      http.get("/api/systems", () => HttpResponse.json({ ...SYSTEMS, pqa: { available: false, slurm_job: "12195",
        reason: "Slurm job 12195 is gone. PaperQA2 needs its GPU for the embedding, so it is switched off." } })),
      http.get("/api/kgbench/collections", () => HttpResponse.json(COLLECTIONS)),
      http.post("/api/systems/runs", async ({ request }) => { sent = await request.json(); return HttpResponse.json({ detail: "the systems are already running (run_x): one run at a time" }, { status: 409 }) }),
    )
    renderRoutes(routes, "/run")
    expect(await screen.findByRole("note", { name: "PaperQA2 is switched off" }, T)).toHaveTextContent("Slurm job 12195 is gone.")
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "PaperQA2" })).toBeDisabled())
    expect(screen.getByRole("checkbox", { name: "PaperQA2" })).not.toBeChecked()
    fireEvent.click(await screen.findByRole("button", { name: "Pick all" }))
    expect(screen.getByText("2 collections, 21 questions, 1 system")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Start" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("one run at a time")
    expect(sent).toEqual({ collections: ["heldout_H03", "my_run"], systems: ["N"], questions: null })
  }, 60_000)
})
