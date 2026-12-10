/** The New papers form: what it sends to the check, and how problems and a passing check are shown. */
import { fireEvent, screen, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import type { PaperRequest } from "@/api/requests"
import { server } from "@/mocks/node"
import { renderWithProviders } from "@/test/render"

import { fromRequest, idProblem, systemsOf, toRequest } from "./form"
import NewPapersPage from "./NewPapersPage"

const T = { timeout: 15_000 }
const SAVED: PaperRequest = {
  id: "r1-legal", method: "Quillrank", followup: "Vexmora", benchmarks: ["Ved-Legal", "Mor-Patents", "Tal-Forum"],
  baselines: ["Kessnet", "Orbdex", "Pellora"], measures: ["nDCG@10", "MRR@10"], depth: 100, year: 2022, notes: "Legal search.",
  questions: [
    { type: "lookup", question: "What nDCG@10?", system: "Quillrank-large", on: "Ved-Legal", measure: "nDCG@10", setting: "default", answer: "0.512" },
    { type: "difference", question: "How much higher?", system: "Quillrank-large", vs: "BM25", on: "Ved-Legal", measure: "nDCG@10", answer: "0.140" },
    { type: "best", question: "Which is best?", on: "Mor-Patents", measure: "MRR@10", answer: "Vexmora-large" },
    { type: "trend", question: "How does it change?", system: "Quillrank-large", on: "Ved-Legal", measure: "nDCG@10", answer: "peak" },
    { type: "list", question: "Which reach 0.6?", on: "Ved-Legal", measure: "MRR@10", above: 0.6, answer: ["Quillrank-large", "Vexmora-large", "Kessnet"] },
  ],
}
const OPTIONS = { folder: "data/seed/grow50/requests", measures: ["MAP", "MRR@10", "nDCG@10"], types: ["lookup", "difference", "best", "trend", "list"],
  shapes: ["falling", "peak", "rising"], depths: [50, 100, 200], saved: [SAVED] }

describe("new papers form", () => {
  it("keeps a saved request unchanged through the form", () => {
    expect(toRequest(fromRequest(SAVED))).toEqual(SAVED)
    expect(systemsOf(fromRequest(SAVED))).toEqual(["BM25", "BM25+RM3", "Kessnet", "Orbdex", "Pellora", "Quillrank-base", "Quillrank-large",
      "Vexmora-base", "Vexmora-large"])
    expect(idProblem("legal-rerank")).toBeNull()
    expect(idProblem("Legal Rerank")).toMatch(/lowercase/)
  })

  it("sends the form to the check and shows the problems, then a passing check", async () => {
    const sent: unknown[] = []
    let reply: object = { ok: false, problems: ["question 1: answer 0.99 is outside the possible range"], message: "1 problem", papers: [], pins: 0, saved: null }
    server.use(
      http.get("/api/requests", () => HttpResponse.json(OPTIONS)),
      http.post("/api/requests/check", async ({ request }) => { sent.push(await request.json()); return HttpResponse.json(reply) }),
    )
    renderWithProviders(<NewPapersPage />)
    expect(screen.getByRole("button", { name: "Check answers" })).toBeDisabled()      // no id yet
    fireEvent.change(await screen.findByLabelText("Start from a saved form", undefined, T), { target: { value: "r1-legal" } })
    expect(screen.getByLabelText("Method")).toHaveValue("Quillrank")
    expect(screen.getAllByRole("group", { name: /^Question \d/ })).toHaveLength(5)
    const first = screen.getByRole("group", { name: "Question 1" })
    fireEvent.change(within(first).getByLabelText("Answer"), { target: { value: "0.99" } })
    fireEvent.click(screen.getByRole("button", { name: "Remove question 5" }))

    fireEvent.click(screen.getByRole("button", { name: "Check answers" }))
    expect(await within(await screen.findByRole("list", { name: "Problems" })).findByText(/outside the possible range/)).toBeInTheDocument()
    const want = { ...SAVED, questions: [{ ...SAVED.questions[0], answer: "0.99" }, ...SAVED.questions.slice(1, 4)] }
    expect(sent).toEqual([{ request: want, save: false, overwrite: false }])

    fireEvent.change(within(first).getByLabelText("Answer"), { target: { value: "0.512" } })
    expect(screen.queryByRole("list", { name: "Problems" })).toBeNull()               // an edit clears the old result
    reply = { ok: true, problems: [], message: "all 4 answers hold", pins: 12, saved: "data/seed/grow50/requests/r1-legal.json",
      papers: [{ id: "P21", title: "Quillrank: Data-Efficient Re-Ranking", type: "method" }] }
    fireEvent.click(screen.getByRole("button", { name: "Check and save" }))
    expect(await screen.findByText("All 4 answers hold")).toBeInTheDocument()
    expect(within(screen.getByRole("list", { name: "Planned papers" })).getByText("Quillrank: Data-Efficient Re-Ranking")).toBeInTheDocument()
    expect(screen.getByText(/Saved to data\/seed\/grow50\/requests\/r1-legal.json. No paper was written./)).toBeInTheDocument()
    expect(sent[1]).toMatchObject({ save: true, overwrite: false })
  }, 60_000)

  it("offers to replace a form that is already saved", async () => {
    const sent: { overwrite: boolean }[] = []
    server.use(
      http.get("/api/requests", () => HttpResponse.json(OPTIONS)),
      http.post("/api/requests/check", async ({ request }) => {
        const body = (await request.json()) as { overwrite: boolean }
        sent.push(body)
        return body.overwrite ? HttpResponse.json({ ok: true, problems: [], message: "all 5 answers hold", pins: 9, papers: [], saved: "x.json" })
          : HttpResponse.json({ detail: "a form named r1-legal is already saved; save again to replace it" }, { status: 409 })
      }),
    )
    renderWithProviders(<NewPapersPage />)
    fireEvent.change(await screen.findByLabelText("Start from a saved form", undefined, T), { target: { value: "r1-legal" } })
    fireEvent.click(screen.getByRole("button", { name: "Check and save" }))
    fireEvent.click(await screen.findByRole("button", { name: "Replace the saved form" }))
    expect(await screen.findByText("All 5 answers hold")).toBeInTheDocument()
    expect(sent.map((s) => s.overwrite)).toEqual([false, true])
  }, 60_000)
})
