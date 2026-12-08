/** The Workbench Papers pane: the domain's papers listed, the picked paper.md rendered as a page (tables too). */
import { fireEvent, screen, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { server } from "@/mocks/node"
import { renderWithProviders } from "@/test/render"

import { PaperPane } from "./PaperPane"

const T = { timeout: 15_000 }
const P1 = ["# QuillRank", "", "QuillRank reaches nDCG@10 of 0.42.", "", "| Model | nDCG@10 |", "|---|---|", "| QuillRank | 0.42 |", ""]
  .join("\n")
const P2 = "# SableRank\n\nSableRank learns with less supervision.\n"

describe("workbench papers pane", () => {
  it("lists the papers and shows the picked paper.md", async () => {
    server.use(
      http.get("/api/evqa/papers/webis", () => HttpResponse.json([{ id: "P1", title: "QuillRank" },
        { id: "P2", title: "SableRank" }])),
      http.get("/api/evqa/papers/webis/P1", () => HttpResponse.json({ id: "P1", title: "QuillRank", text: P1 })),
      http.get("/api/evqa/papers/webis/P2", () => HttpResponse.json({ id: "P2", title: "SableRank", text: P2 })),
    )
    renderWithProviders(<PaperPane domain="webis" />)
    const first = await screen.findByRole("article", { name: "Paper P1" }, T)
    expect(within(first).getByRole("table")).toBeInTheDocument()
    expect(within(first).getByText("QuillRank reaches nDCG@10 of 0.42.")).toBeInTheDocument()
    expect(first.querySelectorAll("mark")).toHaveLength(0)

    fireEvent.click(screen.getByRole("button", { name: /P2/ }))
    const second = await screen.findByRole("article", { name: "Paper P2" }, T)
    expect(within(second).getByText("SableRank learns with less supervision.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /P2/ })).toHaveAttribute("aria-current", "true")
  }, 30_000)

  it("says so when the domain has no papers", async () => {
    server.use(http.get("/api/evqa/papers/webis", () => HttpResponse.json([])))
    renderWithProviders(<PaperPane domain="webis" />)
    expect(await screen.findByText(/No papers yet for/, undefined, T)).toBeInTheDocument()
  })
})
