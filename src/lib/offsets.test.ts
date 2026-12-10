import { describe, expect, it } from "vitest"

import { jsOffset } from "./offsets"

describe("jsOffset", () => {
  it("leaves offsets alone in plain text and shifts them after a character outside the basic plane", () => {
    expect(jsOffset("nDCG = 0.42")(7)).toBe(7)
    const text = "a𝛼b 0.42"                       // the Greek letter is 1 for Python and 2 for JavaScript
    const at = jsOffset(text)
    expect(text.slice(at(4), at(8))).toBe("0.42")
    expect(at(99)).toBe(text.length)
  })
})
