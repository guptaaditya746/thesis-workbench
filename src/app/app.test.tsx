/** The frame of the app: the sidebar holds exactly the four pages, and an unknown address says so. */
import { screen, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { describe, expect, it } from "vitest"

import { server } from "@/mocks/node"
import { renderRoutes } from "@/test/render"

import { routes } from "./routes"

const T = { timeout: 15_000 }

describe("app", () => {
  it("has the four pages in the sidebar and nothing of the older corpus", async () => {
    server.use(http.get("/api/kgbench/collections", () => HttpResponse.json([])))
    renderRoutes(routes, "/")
    const nav = await screen.findByRole("navigation", { name: "Pages" }, T)
    expect(within(nav).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Generate", "/generate"], ["Collections", "/collections"], ["Run systems", "/run"], ["Evaluation", "/evaluation"]])
    expect(await screen.findByText("No collections yet", undefined, T)).toBeInTheDocument()
  }, 60_000)

  it("says so when the address is unknown, also for the removed pages", async () => {
    for (const gone of ["/story/map", "/papers", "/questions", "/ask", "/scores", "/new-papers"]) {
      const view = renderRoutes(routes, gone)
      expect(await screen.findByText("No such page", undefined, T)).toBeInTheDocument()
      view.unmount()
    }
  }, 60_000)
})
