/** The Workbench page: four tabs (Run, Evaluation, Ask, Papers), opens on Run, and calls only live endpoints
 * (MSW fails any request without a handler, src/test/hooks.ts). */
import { fireEvent, screen } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { routes } from "@/app/routes"
import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

const FIRST = { timeout: 40_000 }   // the first render loads the lazy route
const T = { timeout: 15_000 }

describe("workbench page", () => {
  it("has the four tabs and each opens without a removed endpoint", async () => {
    const seen: string[] = []
    server.events.on("request:start", ({ request }) => { seen.push(new URL(request.url).pathname) })
    server.use(
      http.get("/api/evqa/runs", () => HttpResponse.json([])),
      http.get("/api/evqa/ask/job", () => HttpResponse.json({ state: "idle" })),
      http.get("/api/evqa/ask/questions/webis", () => HttpResponse.json([])),
      http.get("/api/evqa/papers/webis", () => HttpResponse.json([{ id: "P1", title: "QuillRank" }])),
      http.get("/api/evqa/papers/webis/P1", () => HttpResponse.json({ id: "P1", title: "QuillRank", text: "# QuillRank\n" })),
    )
    renderRoutes(routes, "/workbench")
    const tabs = await screen.findAllByRole("tab", undefined, FIRST)
    expect(tabs.map((t) => t.textContent)).toEqual(["Run", "Evaluation", "Ask", "Papers"])
    expect(screen.getByRole("tab", { name: "Run" })).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByText(/No runs yet/, undefined, T)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: "Evaluation" }))
    expect(await screen.findByText(/No runs yet/, undefined, T)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: "Ask" }))
    expect(await screen.findByRole("region", { name: "Ask" }, T)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: "Papers" }))
    expect(await screen.findByRole("article", { name: "Paper P1" }, T)).toBeInTheDocument()
    server.events.removeAllListeners()
    const dead = /^\/api\/evqa\/(dataset|files?|questions|review|plots)(\/|$)|\/(graph|explain)\//
    expect(seen.filter((p) => dead.test(p))).toEqual([])
    expect(seen).toContain("/api/evqa/papers/webis/P1")
  }, 60_000)
})
