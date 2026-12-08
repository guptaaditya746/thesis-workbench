/** The Workbench Ask pane: pick or type a question, check the Spec cards, lock, watch the steps, see the score. */
import { fireEvent, screen, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { routes } from "@/app/routes"
import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

const T = { timeout: 15_000 }
const FIRST = { timeout: 40_000 }   // the first render loads the lazy route
const QID = "Q-benchl-01"
const QUESTION = "For Pedim v. Detam Media, what number is reported for costs awarded?"
const RUN = "ask-webis-20261125-120000-abc"
const spec = { qid: QID, question: QUESTION, type: "lookup", subjects: [{ label: "Pedim v. Detam Media", known: false }],
  comparator: null, measure: { label: "costs awarded", known: true }, fixed: {},
  open_points: [{ id: "time_point", question: "Which ruling?", choice: "all", source: "default" },
    { id: "court", question: "Which court?", choice: "all", source: "default" }], columns: ["time_point"], dialogue: [], locked: true }
const asks = [{ point: "other_names", ask: "Do you know other names for it?" }, { point: "time_point", ask: "Which ruling?" }]
const specJob = { state: "done", kind: "spec", run_id: RUN, qid: QID, domain: "webis", question: QUESTION, has_gold: true,
  error: null, draft: { spec, asks } }
const steps = (last: string) => ["spec", "find", "extract", "link", "answer"].map((s) =>
  ({ step: s, state: s === "answer" ? last : "done", seconds: 1.25, count: 1 }))
const answer = { qid: QID, type: "lookup", columns: [], table: [{ cells: {}, value: "94", unit: "EUR thousand", rows: [0] }],
  sentence: "Pedim v. Detam Media awarded costs of 94 EUR thousand.", not_reported: false }
const runDetail = { run_id: RUN, config: { name: "ask-webis", domain: "webis", questions: [QID] }, eval: null,
  questions: { [QID]: { spec, find: [], rows: [], answer } }, events: [] }

function mockApi(job: object, onPost: (path: string, body: unknown) => Response | undefined = () => undefined) {
  server.use(
    http.get("/api/evqa/ask/questions/webis", () => HttpResponse.json([
      { qid: QID, question: QUESTION, split: "test", has_gold: true,
        intent_card: [{ point: "other_names", answer: "I know no other names." }, { point: "papers", answer: "all" }] }])),
    http.get("/api/evqa/ask/job", () => HttpResponse.json(job)),
    http.get("/api/evqa/runs", () => HttpResponse.json([])),     // the Run tab opens first
    http.get(`/api/evqa/runs/${RUN}`, () => HttpResponse.json(runDetail)),
    http.post("/api/evqa/ask/:what", async ({ request, params }) => {
      const body = await request.json()
      return onPost(String(params.what), body) ?? HttpResponse.json({ ...specJob, state: "running", draft: null })
    }),
  )
}

async function openAsk() {
  renderRoutes(routes, "/workbench")
  fireEvent.click(await screen.findByRole("tab", { name: "Ask" }, FIRST))
}

describe("workbench ask pane", () => {
  it("starts a Spec job for a picked question", async () => {
    const posts: unknown[] = []
    mockApi({ state: "idle" }, (path, body) => { posts.push({ path, body }); return undefined })
    await openAsk()
    const pick = await screen.findByRole("combobox", { name: /Pick a question/ }, T)
    fireEvent.change(pick, { target: { value: QID } })
    expect(screen.getByText("has a true answer")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Make the Spec" }))
    expect(await screen.findByText("Reading the question and making the Spec…", undefined, T)).toBeInTheDocument()
    expect(posts).toEqual([{ path: "spec", body: { domain: "webis", qid: QID } }])
  })

  it("shows the Spec as cards, takes answers and constraints, and locks", async () => {
    let locked: unknown = null
    mockApi(specJob, (path, body) => {
      if (path === "lock") { locked = body; return HttpResponse.json({ ...specJob, kind: "run", state: "running", steps: steps("running") }) }
      return undefined
    })
    await openAsk()
    const cards = await screen.findByRole("region", { name: /Spec: check it/ }, T)
    expect(within(cards).getByText("Pedim v. Detam Media")).toBeInTheDocument()
    expect(within(cards).getByText("not known")).toBeInTheDocument()
    expect(within(cards).getByDisplayValue("I know no other names.")).toBeInTheDocument()   // from the intent card
    expect(within(cards).getByText(/court/)).toBeInTheDocument()                           // not asked: default shown
    fireEvent.change(within(cards).getByRole("textbox", { name: /Which ruling\?/ }), { target: { value: "the appeal" } })
    expect(within(cards).getByText(/2 of at most 3 used/)).toBeInTheDocument()
    fireEvent.click(within(cards).getByRole("button", { name: "+ constraint" }))
    fireEvent.change(within(cards).getByRole("textbox", { name: "Constraint 1 name" }), { target: { value: "bad key" } })
    expect(within(cards).getByRole("button", { name: "Lock and run" })).toBeDisabled()
    fireEvent.change(within(cards).getByRole("textbox", { name: "Constraint 1 name" }), { target: { value: "year" } })
    fireEvent.change(within(cards).getByRole("textbox", { name: "Constraint 1 value" }), { target: { value: "2016" } })
    fireEvent.click(within(cards).getByRole("button", { name: "Lock and run" }))
    expect(await screen.findByText("Running Find, Extract and Answer…", undefined, T)).toBeInTheDocument()
    expect(locked).toEqual({ run_id: RUN, answers: { other_names: "I know no other names.", time_point: "the appeal" },
      constraints: { year: "2016" } })
  })

  it("shows the steps, the run's answer and the score with its stand-in note", async () => {
    mockApi({ ...specJob, kind: "run", draft: undefined, steps: steps("done"), score_state: { state: "scored" },
      score: { kind: "paperfactory", type: "lookup", answerable: true, l1: 0.25, l2: 1, l2_values: 1,
        l3_text: { score: 1, exact: true, claims: 1 } } })
    await openAsk()
    const steps_ = await screen.findByRole("list", { name: "Steps" }, T)
    expect(within(steps_).getByText("Answer")).toBeInTheDocument()
    expect(within(steps_).getAllByText(/1\.3 s/)).toHaveLength(5)
    expect(await screen.findByText("Pedim v. Detam Media awarded costs of 94 EUR thousand.", undefined, T)).toBeInTheDocument()
    expect(screen.getByText(/L3 text 1$/)).toBeInTheDocument()
    expect(screen.getByText(/they are upper bounds/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Open in the Run pane" })).toBeInTheDocument()
  })

  it("says no gold for a typed question and shows a refused job plainly", async () => {
    mockApi({ ...specJob, qid: "ASK-1a2b3c", kind: "run", has_gold: false, draft: undefined, steps: steps("done") },
      (path) => path === "spec" ? HttpResponse.json({ detail: "a job is already running (x); wait for it or cancel it" },
        { status: 409 }) : undefined)
    await openAsk()
    expect(await screen.findByText(/No gold: this question has no true answer/, undefined, T)).toBeInTheDocument()
    fireEvent.change(screen.getByRole("textbox", { name: "Your own question" }), { target: { value: "How long?" } })
    expect(screen.getByText(/gets no score/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Make the Spec" }))
    expect(await screen.findByText(/Not now \(HTTP 409\)/, undefined, T)).toBeInTheDocument()
    expect(screen.getByText(/already running/)).toBeInTheDocument()
  })

  it("shows a failed job and lets a running job be cancelled", async () => {
    let cancelled = false
    mockApi({ ...specJob, state: "running", draft: null },
      (path) => { if (path === "cancel") { cancelled = true; return HttpResponse.json({ ...specJob, state: "cancelled",
        error: "cancelled by you", draft: null }) } return undefined })
    await openAsk()
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }, T))
    expect(await screen.findByRole("alert", undefined, T)).toHaveTextContent("The Spec step was cancelled: cancelled by you")
    expect(cancelled).toBe(true)
  })
})
