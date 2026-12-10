/// <reference types="node" />
/**
 * Marks in the paper viewer: every span becomes a `<mark>`, in Markdown tables, in raw HTML tables, next to
 * Markdown signs and when two kinds overlap. The last block reads real papers: from the story bundle
 * (public/story/papers) when it is there, else from the thesis repo's data folder; it is skipped when neither is.
 * Set VITE_STORY_ALL_PAPERS=1 to check every paper instead of two.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { insertMarks, type PaperMark, renderedMarks } from "./marks"
import { PaperText } from "./PaperText"

const at = (text: string, piece: string, kind: string, id: string, from = 0): PaperMark => {
  const start = text.indexOf(piece, from)
  if (start < 0) throw new Error(`fixture: "${piece}" is not in the text`)
  return { start, end: start + piece.length, kind, id }
}
const piecesOf = (root: ParentNode, n: number) =>
  [...root.querySelectorAll("mark[data-n]")].filter((el) => (el.getAttribute("data-n") ?? "").split(" ").includes(String(n)))
const textOf = (root: ParentNode, n: number) => piecesOf(root, n).map((el) => el.textContent).join("")

const PIPE = ["# QuillRank", "", "QuillRank reaches **0.42** nDCG@10, a gain of 0.03 over BM25.", "",
  "| Model | nDCG@10 | MRR |", "|:---|---:|---:|", "| BM25 | 0.39 | 0.51 |", "| QuillRank | **0.42** | 0.55 |", "",
  "![Figure 1](figures/P1-fig1.png)", "", "See [the code](https://example.org/0.42/code).", ""].join("\n")

const HTML = ["# Tevada", "", "**Table 2.** Results.", "", "<table>", "<thead>",
  '<tr><th rowspan="2">System</th><th colspan="2">Hux-Health</th></tr>', "<tr><th>nDCG@10</th><th>Recall</th></tr>",
  "</thead>", "<tbody>", "<tr><td>BM25</td><td>0.405</td><td>0.742</td></tr>",
  "<tr><td>Tevada</td><td><b>0.550</b></td><td>0.823</td></tr>", "</tbody>", "</table>", "", "Tevada wins by 0.145.", ""]
  .join("\n")

describe("paper marks", () => {
  it("marks numbers in running text and in a Markdown table, and keeps the table", () => {
    const marks = [at(PIPE, "0.03", "fact", "F1"), at(PIPE, "0.39", "fact", "F2"), at(PIPE, "0.55", "fact", "F3"),
      at(PIPE, "0.42", "fact", "F4", PIPE.indexOf("| QuillRank"))]
    const { container } = render(<PaperText text={PIPE} marks={marks} />)
    expect(renderedMarks(container).size).toBe(marks.length)
    expect(container.querySelectorAll("mark")).toHaveLength(marks.length)
    marks.forEach((m, n) => expect(textOf(container, n)).toBe(PIPE.slice(m.start, m.end)))
    expect(container.querySelectorAll("table tbody tr")).toHaveLength(2)
    expect(container.querySelectorAll("table tbody tr")[1].querySelectorAll("td")).toHaveLength(3)
    expect(container.querySelector('mark[data-id="F4"]')?.closest("strong")).not.toBeNull()
    expect(container.querySelector('mark[data-id="F2"]')).toHaveAttribute("data-kind", "fact")
  })

  it("marks cells of a raw HTML table and keeps rowspan and colspan", () => {
    const marks = [at(HTML, "0.405", "fact", "F1"), at(HTML, "0.550", "fact", "F2"), at(HTML, "0.823", "fact", "F3"),
      at(HTML, "0.145", "fact", "F4")]
    const { container } = render(<PaperText text={HTML} marks={marks} />)
    expect(renderedMarks(container).size).toBe(marks.length)
    expect(container.querySelectorAll("mark")).toHaveLength(marks.length)
    expect(container.querySelector('th[rowspan="2"]')).not.toBeNull()
    expect(container.querySelector('th[colspan="2"]')).not.toBeNull()
    expect(container.querySelector('mark[data-id="F2"]')?.closest("td")).not.toBeNull()
    expect(container.querySelector('mark[data-id="F2"]')?.closest("b")).not.toBeNull()
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2)
  })

  it("shows two kinds on the same words, and each alone where only one covers", () => {
    const gold = at(HTML, "0.550", "gold", "g1")
    const row = HTML.indexOf("<td>Tevada</td>")
    const cited: PaperMark = { start: row, end: HTML.indexOf("</tr>", row), kind: "cited", id: "c1" } // the whole row, tags too
    const { container } = render(<PaperText text={HTML} marks={[gold, cited]} />)
    expect(renderedMarks(container).size).toBe(2)
    const both = container.querySelector('mark[data-kind="cited gold"]')
    expect(both).toHaveTextContent("0.550")
    expect(both).toHaveAttribute("data-id", "g1") // the inner mark is the one a click names
    expect(textOf(container, 1)).toBe("Tevada0.5500.823")
    expect(piecesOf(container, 1).length).toBe(3) // one piece per cell: the row is still a row
    expect(container.querySelectorAll("tbody tr")[1].querySelectorAll("td")).toHaveLength(3)
  })

  it("survives spans that touch Markdown signs", () => {
    const bold = PIPE.indexOf("**0.42**")
    const marks: PaperMark[] = [
      { start: bold, end: bold + 8, kind: "fact", id: "whole-bold" }, // **0.42** with its stars
      { start: bold + 2, end: PIPE.indexOf(", a gain"), kind: "cited", id: "out-of-bold" }, // 0.42** nDCG@10
      { start: 0, end: 11, kind: "gold", id: "heading" }, // "# QuillRank"
      { start: PIPE.indexOf("| BM25"), end: PIPE.indexOf("| QuillRank") - 1, kind: "gold", id: "row" }, // a whole table line
    ]
    const { container } = render(<PaperText text={PIPE} marks={marks} />)
    expect(renderedMarks(container).size).toBe(marks.length)
    expect(textOf(container, 0)).toBe("0.42")
    expect(textOf(container, 1)).toBe("0.42 nDCG@10")
    expect(container.querySelector("h1 mark")).toHaveTextContent("QuillRank")
    expect(textOf(container, 3)).toBe("BM250.390.51")
    expect(container.querySelector("p strong")).toHaveTextContent("0.42")
    expect(container.querySelectorAll("table tbody tr")).toHaveLength(2)
    expect(container.textContent).not.toMatch(/[-]/)
  })

  it("says so when a span has no place in the text, and never breaks the link", () => {
    const inUrl = at(PIPE, "0.42", "fact", "F9", PIPE.indexOf("https://"))
    const { container } = render(<PaperText text={PIPE} marks={[inUrl]} />)
    expect(insertMarks(PIPE, [inUrl]).dropped).toEqual([0])
    expect(container.querySelectorAll("mark")).toHaveLength(0)
    expect(screen.getByText(/1 marked place is not on the rendered page/)).toBeInTheDocument()
    expect(container.querySelector("a")).toHaveAttribute("href", "https://example.org/0.42/code")
  })

  it("calls back with the id on click and shows a placeholder for a figure", () => {
    const onMarkClick = vi.fn()
    const marks = [at(PIPE, "0.39", "fact", "F2")]
    const { container } = render(<PaperText text={PIPE} marks={marks} onMarkClick={onMarkClick} activeId="F2" />)
    const mark = container.querySelector('mark[data-id="F2"]')!
    fireEvent.click(mark)
    expect(onMarkClick).toHaveBeenCalledWith("F2", ["F2"])
    expect(mark).toHaveAttribute("data-active")
    expect(container.querySelector("img")).toBeNull()
    expect(screen.getByRole("img", { name: "Figure 1" })).toHaveTextContent(/no image exists/)
  })
})

// ------------------------------------------------------------------------------------------- real papers

const here = path.dirname(fileURLToPath(import.meta.url))
const frontend = path.resolve(here, "../../..")
const bundle = path.join(frontend, "public/story/papers")
const dataset = path.resolve(frontend, "../data/dataset/webis100")
const factsFile = path.resolve(frontend, "../data/seed/webis100/facts.jsonl")

/** `damaged`: the generator broke this row on purpose; Markdown may then not draw its last cell at all. */
interface Real { id: string; text: string
  spans: { start: number; end: number; shown: string; id: string; damaged: boolean }[] }
type Where = { damaged?: unknown } | undefined

function realPapers(): Real[] {
  if (existsSync(bundle) && readdirSync(bundle).some((f) => f.endsWith(".json"))) {
    return readdirSync(bundle).filter((f) => f.endsWith(".json")).map((f) => {
      const p = JSON.parse(readFileSync(path.join(bundle, f), "utf8")) as
        { id: string; text: string; facts: { id: string; shown: string; spans: [number, number][]; where: Where }[] }
      return { id: p.id, text: p.text, spans: p.facts.flatMap((x) => x.spans.map(([start, end]) =>
        ({ start, end, shown: x.shown, id: x.id, damaged: !!x.where?.damaged }))) }
    })
  }
  if (!existsSync(dataset) || !existsSync(factsFile)) return []
  const facts = readFileSync(factsFile, "utf8").split("\n").filter(Boolean)
    .map((l) => JSON.parse(l) as { id: string; paper: string; shown: string; spans: [number, number][]; where: Where })
  return readdirSync(dataset).map((id) => {
    const text = readFileSync(path.join(dataset, id, "paper.md"), "utf8")
    const cut = (n: number) => Array.from(text).slice(0, n).join("").length // Python offset -> JS offset
    return { id, text, spans: facts.filter((x) => x.paper === id)
      .flatMap((x) => x.spans.map(([s, e]) =>
        ({ start: cut(s), end: cut(e), shown: x.shown, id: x.id, damaged: !!x.where?.damaged }))) }
  })
}

const all = realPapers().filter((p) => p.spans.length > 0)
const html = all.filter((p) => p.text.includes("<table"))
const pipe = all.filter((p) => !p.text.includes("<table") && /^\|.*\|$/m.test(p.text))
const whole = (p: Real) => !p.spans.some((s) => s.damaged)
const broken = all.filter((p) => !whole(p))
// one paper with an HTML table, one with a Markdown table, one with a row broken on purpose
const picked = import.meta.env.VITE_STORY_ALL_PAPERS ? all
  : [html.find(whole), pipe.find(whole), broken.find((p) => !p.text.includes("<table")) ?? broken[0]].filter((p) => p !== undefined)

describe.skipIf(picked.length === 0)("paper marks on real papers", () => {
  it("has a paper with an HTML table and one with a Markdown table", () => {
    expect(html.filter(whole).length).toBeGreaterThan(0)
    expect(pipe.filter(whole).length).toBeGreaterThan(0)
  })

  it.each(picked.map((p) => [p.id, p] as const))("%s: one rendered mark per planted span, on the printed number", (_id, p) => {
    if (whole(p)) expect(p.spans.length).toBeGreaterThan(0)
    const marks = p.spans.map((s) => ({ start: s.start, end: s.end, kind: "fact", id: s.id }))
    const plain = render(<PaperText text={p.text} />)
    const tables = plain.container.querySelectorAll("table").length
    const cells = plain.container.querySelectorAll("td, th").length
    plain.unmount()

    const { container, unmount } = render(<PaperText text={p.text} marks={marks} />)
    expect(insertMarks(p.text, marks).dropped).toEqual([])
    const seen = renderedMarks(container)
    // Only a number in a row the generator broke on purpose may be missing: Markdown does not draw a cell
    // beyond the last column. The page then says how many marks are not on it.
    const lost = p.spans.filter((_s, n) => !seen.has(n))
    expect(lost.filter((s) => !s.damaged)).toEqual([])
    expect(seen.size).toBe(marks.length - lost.length)
    expect(container.querySelector("p[data-lost]")).toHaveAttribute("data-lost", String(lost.length))
    // spans of two facts never overlap, so the count of <mark> elements is the count of spans too
    expect(container.querySelectorAll("mark[data-n]")).toHaveLength(seen.size)
    p.spans.forEach((s, n) => { if (seen.has(n)) expect(textOf(container, n)).toBe(s.shown) })
    // the marks did not change the page around them
    expect(container.querySelectorAll("table")).toHaveLength(tables)
    expect(container.querySelectorAll("td, th")).toHaveLength(cells)
    expect(container.textContent).not.toMatch(/[-]/)
    unmount()
  }, 120_000)
})
