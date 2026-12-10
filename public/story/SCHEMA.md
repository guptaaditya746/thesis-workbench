# Story bundle: the file contract

Static JSON for the presentation screens. Written by `python3 experiments/research-eval/export_story.py`
(no model call). Types and fetch helpers: `frontend/src/pages/story/bundle.ts`. Nothing here is edited by hand;
the hand-kept input is `experiments/research-eval/caveats.json`.

```
story/
  index.json                    counts, research lines, paper list, sets with runs and arms, question lists, caveats
  papers/<P>.json               one paper: text, planted facts, truth tables, writer log        (P1 .. P100)
  questions/<set>/<qid>.json    one question: gold, and per run and arm the output file + its score row
  scores/<set>.json             per run the scorer's scores.json, mean/min/max over runs, optional funnel
  audit.json                    table-reader audit by table feature; hidden-row test
```

## Rules that hold for the whole bundle

1. **Offsets.** Every `start` / `end` and every `[start, end]` pair in the bundle is a JavaScript string offset
   (UTF-16 units) into `papers/<P>.json` `text`: `text.slice(start, end)` is the marked text. The source files use
   Python offsets (code points); the export converts them and stops if a fact span does not cut the fact's `shown`.
   A raw arm-N output that did NOT pass through the export (the live API) still has Python offsets: pass it through
   `toJsOffsets(output, texts)` from `bundle.ts` first. (Both are equal as long as no paper holds a character
   outside the Basic Multilingual Plane; today none does. Do not rely on that.)
2. **Paper text** is `paper.md` byte for byte. Figure images named in it do not exist; nothing is exported for them.
3. **Every count** in `index.json` is `{ "n", "source", "date" }`: the number, the repo-relative file it was counted
   from, and that file's last-change time (local time, minutes).
4. **Arms** (systems): `N` agent with checked evidence, `F` agent with a free answer, `S` one call with a free
   answer, `N1` one call with checks, `A-own` minimal baseline, `L` compiler-lite. `L` runs in run 1 only.
5. **Outcomes**, one per question and arm, in display order: `fsc` (right and supported), `right_unsupported`,
   `right_unflagged`, `wrong`, `wrong+q`, `unsupported`, `abstained`, `abstained_ok`, `gave_up`, `error`.
   Plain labels are in `index.json` `outcomes`. A zero count is left out of the scorer's objects (read missing as 0).
6. A set whose question or gold file or run folder does not exist yet is not in `sets`; it is named in
   `skipped_sets`. Screens must work with whatever `sets` holds.
7. Not exported, by decision: the old "prism" layer numbers (L0 to L3).

## index.json

| field | what |
|---|---|
| `generated` | when the export ran |
| `offsets` | always `"utf16"` |
| `corpus` | `{ name, writer, prompts, seed }` from `world.json` |
| `counts` | `papers`, `papers_grown`, `lines`, `facts`, `facts_printed`, `tables`, `figures`: each `{n, source, date}`; `questions`: `{ <set>: {n, source, date} }` |
| `lines` | the research lines of the world, as in `world.json` (`n`, `sets`, `baselines`, `X`, `measures`, `depth`, `year`, `papers` = role -> paper id, `comps`, `team`, `task`) |
| `papers` | one row per paper: `id`, `title`, `grown`, `type`, `line`, `year`, `venue`, `facts`, `tables`, `words` |
| `sets` | one entry per question set that has files (below) |
| `skipped_sets` | `[{ name, missing: [paths] }]` |
| `arm_labels` | arm -> plain label |
| `outcomes` | `[{ key, label }]` in display order |
| `caveats` | the checked content of `caveats.json` |

`papers[].grown` is false for P1..P20: they were carried over from an earlier generator, have no entry in the
world and no facts in the new shape (`type`, `line`, `year`, `venue`, `words` are null, `facts` and `tables` 0).

A set:

| field | what |
|---|---|
| `name` | folder name under `runs/research/` and under `questions/` and `scores/` in this bundle |
| `questions_file`, `gold_file` | repo-relative source files |
| `runs` | `[{ run, folder, arms: [...], scored }]`; `scored` = date of that run's `scores.json` |
| `arms` | every arm that has at least one run |
| `types` | question type -> number of questions |
| `questions` | `[{ qid, question, type, family, kind, papers }]`; `papers` = papers of the gold facts and of the gold scope |

Examples:

```json
"counts": { "facts": { "n": 4868, "source": "data/seed/webis100/facts.jsonl", "date": "2026-12-08T23:06" } }
"papers": [ { "id": "P23", "title": "Mirdex: Calibrated Re-Ranking for Health Search", "grown": true,
              "type": "method", "line": 0, "year": 2021, "venue": "ECIR", "facts": 70, "tables": 5, "words": 1970 } ]
"sets":   [ { "name": "dev2", "questions_file": "data/seed/webis100/questions/dev.questions.jsonl",
              "gold_file": "data/seed/webis100/questions/dev.gold.json",
              "runs": [ { "run": "run1", "folder": "runs/research/dev2/run1",
                          "arms": ["A-own", "F", "L", "N", "N1", "S"], "scored": "2026-12-09T00:17" } ],
              "arms": ["A-own", "F", "L", "N", "N1", "S"], "types": { "lookup": 16, "best": 6, "list": 3, "effect": 6, "trend": 2 },
              "questions": [ { "qid": "d12", "question": "In \"Mirdex: ...\", what is the absolute difference ...",
                               "type": "effect", "family": "cross_table", "kind": "value", "papers": ["P23"] } ] } ]
"caveats": [ { "id": "c6", "text": "The baseline's answer format may not hold answers with several items.",
               "status": "being fixed", "screens": [7], "arms": ["A-own"], "sets": [], "qids": [], "papers": [] } ]
```

Caveat `status` is `"open"`, `"being fixed"` or `"fixed"`. An empty `arms` / `sets` / `qids` / `papers` list means
"not tied to one". `qids` are written `<set>/<qid>`.

## papers/<P>.json

| field | what |
|---|---|
| `id`, `title`, `grown`, `type`, `line`, `year`, `venue`, `authors` | from `world.json` `papers` (null / [] when not grown; `title` is then the first heading of the text) |
| `text` | `paper.md` as it is |
| `facts` | the planted numbers of this paper, from `facts.jsonl` (below) |
| `tables` | this paper's truth tables from `world.json` `tables`, as they are |
| `figures` | this paper's entries of `world.json` `figures` (caption, `hidden` fact ids, `shows`); no image |
| `writer_log` | `{ words, steps, fallback_sections }` from `grow-report.json`, or null when not grown |

A fact: `id`, `kind` (`result`, `stat`, `setup`, `delta`), `about` (the system or test set), `measure`, `on` (test
set), `setting` (conditions), `value`, `shown` (as printed), `unit`, `printed`, `where`, `spans`.
`where` is one of `{table, row, col}` (0-based place in the truth table; plus `damaged: true` when the generator
broke that row on purpose), `{slot: true}` (a number in running text) or `{figure}` (only drawn, never printed:
`printed` false and `spans` empty). `spans` is `[[start, end], ...]`.

A truth table: `id`, `paper`, `n` (printed number), `caption`, `cols` (header path per column), `rows`
(`cells: [{text, fact, at}]`, `group`, `marks`), `label_col`, `layout` (`pipe`, `html`, `flat2`), `notes`, `cont`,
`damage`, `kind`, `grouping`. `cells[].fact` is a fact id or null.

A writer-log step: `sections` (headings written in this call group), `calls`, `first_problems` (what the checker
asked the writer to repair), `fallback` (sections code wrote itself); sometimes `rewritten_alone` and
`cut_sentences` (headings); the last step (`sections: ["(verify)"]`) also has `flagged` (a count) and `cut`
(sentences removed). `writer_log.words` is the word count of the text; `fallback_sections` collects every step's
`fallback`.

```json
{ "id": "P23", "title": "Mirdex: Calibrated Re-Ranking for Health Search", "grown": true, "type": "method", "line": 0,
  "year": 2021, "venue": "ECIR", "authors": ["Greta Mertens", "Emil Brandner", "Tobias Haverkamp"],
  "text": "# Mirdex: Calibrated Re-Ranking for Health Search\n\nGreta Mertens, ...",
  "facts": [ { "id": "F144", "kind": "result", "about": "Mirdex-large", "measure": "nDCG@10", "on": "Hux-Health",
               "setting": { "params": "default", "depth": 100, "without": "query expansion" }, "value": "0.560",
               "shown": "0.560", "unit": "", "printed": true,
               "where": { "table": "P23/T3", "row": 3, "col": 1 }, "spans": [[9411, 9416]] } ],
  "tables": [ { "id": "P23/T3", "paper": "P23", "n": 3, "caption": "Ablation of Mirdex-large on Hux-Health (default parameters, top 100).",
                "cols": [["Variant"], ["nDCG@10"], ["MRR@10"]],
                "rows": [ { "cells": [ { "text": "Full model", "fact": null, "at": -1 }, { "text": "0.563", "fact": "F138", "at": 0 } ],
                            "group": "", "marks": [] } ],
                "label_col": 0, "layout": "pipe", "notes": [], "cont": 0, "damage": null, "kind": "ablation", "grouping": "" } ],
  "figures": [],
  "writer_log": { "words": 1970, "fallback_sections": [],
                  "steps": [ { "sections": ["## Abstract", "## 1 Introduction", "## 2 Related Work"], "calls": 2,
                               "first_problems": ["remove this sentence from '## 2 Related Work': no item asks for it ..."],
                               "fallback": [] } ] } }
```

### Building a paper object in code

The export builds every `papers/<P>.json` with one pure function (no file read, no dependence on the webis100
folder), so a backend can build the same object for a paper that is written live:

```python
import importlib.util
spec = importlib.util.spec_from_file_location("export_story", "<repo>/experiments/research-eval/export_story.py")
export_story = importlib.util.module_from_spec(spec); spec.loader.exec_module(export_story)   # does not run the export

paper = export_story.paper_object(paper_id, text, facts, world, writer_log)    # -> the dict of papers/<P>.json
```

| argument | what |
|---|---|
| `paper_id` | `"P23"` |
| `text` | the paper exactly as written (the content of `paper.md`) |
| `facts` | this paper's records as in `facts.jsonl` (a list of dicts; `spans` in Python offsets; needs `id`, `kind`, `about`, `measure`, `on`, `setting`, `value`, `shown`, `unit`, `printed`, `where`, `spans`) |
| `world` | as `world.json`: `{"papers": {id: {...}}, "tables": {id: {...}}, "figures": {id: {...}}}`. For a live paper a small world with one research line is enough. Read from it: `papers[paper_id]` (`title`, `type`, `line`, `year`, `venue`, `authors`) and every table and figure whose `paper` is `paper_id`. A paper that is not in `world["papers"]` comes out with `grown: false` |
| `writer_log` | as `grow-report.json` `logs[paper_id]` (a list of steps, each with at least `fallback`), or `None` |

It converts the fact spans to JavaScript offsets and raises `ValueError` when a fact span does not cut the fact's
`shown` text out of `text`, or when `printed` and "has a span" disagree. The module needs only the standard library.

## questions/<set>/<qid>.json

| field | what |
|---|---|
| `set`, `qid`, `question`, `type`, `family`, `kind` | `type` is `lookup`, `effect`, `best`, `trend` or `list`; `kind` is the answer shape the scorer checks |
| `papers` | papers of the gold facts and the gold scope (the same list as in `index.json`) |
| `gold` | the gold entry as in the gold file; only the fact spans are converted to JS offsets |
| `runs` | `{ <run>: { <arm>: ArmResult } }`; an arm that did not run in a run is absent |

Gold fields: `kind` (`value`, `values`, `name`, `names`, `name_value`, `trend`, `points`, `abstain`), `answer`
(absent for `abstain`), `answer_facts`, `pool_facts` (every candidate of a ranking or list), `facts` (id -> fact
with `paper`, `about`, `measure`, `on`, `setting`, `value`, `shown`, `spans`, `where`), `tests` (what the question
checks, plain words), `line`, `derived_by`. Sometimes: `scope` (`{papers: [...]}`), `value`, `values` + `steps`
(trend), `alternatives` (other fact sets that also carry the answer), and the policy fields `abs_ok`, `default`,
`needs_qualification`, `unresolved`, `unresolved_matter`, `trap`, `near`, `reason`, `figure`, `hidden_value`,
`abstain_ok`.

An **ArmResult**:

| field | what |
|---|---|
| `output` | the arm's output file. For `N`, `F`, `S`, `N1` this is a `ResearchOutput` (next section). For `A-own` and `L` it is that system's own shape (untyped). Every `{paper, start, end}` inside is converted to JS offsets, nothing else is changed. Null when the arm wrote no file. |
| `score` | the scorer's row for this question and arm (below) |
| `cited` | `[{paper, start, end}]`: the spans the scorer counted as this arm's citations (works for every arm) |
| `considered` | `[{paper, start, end}]`: the candidates the arm listed. For `N` this is by code; for other arms it is what they chose to show |
| `shown` | only `N`, `F`, `S`, `N1`: `[{id, paper, start, end}]`, the objects the model was shown in full (`output.seen` turned into spans; a table that continues has one entry per block) |

A score row: `outcome`, `right`, `supported`, `trap` (name of a planted trap value that was given, or ""),
`scope_violation`, `pool` (true / false / null: did the cited or considered evidence hold every gold candidate),
`family`, `status`, `values`, `names`, `calls`, `turns`, `text` (first 300 characters of the answer); sometimes
`direction`, `points`, `policy`.

```json
{ "set": "dev2", "qid": "d12", "type": "effect", "family": "cross_table", "kind": "value", "papers": ["P23"],
  "question": "In \"Mirdex: Calibrated Re-Ranking for Health Search\", what is the absolute difference in nDCG@10 ...",
  "gold": { "family": "cross_table", "type": "effect", "tests": "one value from the ablation table, one from the main table",
            "kind": "value", "answer": "0.010", "answer_facts": ["F144", "F112"], "pool_facts": ["F144", "F112"],
            "abs_ok": true, "scope": { "papers": ["P23"] },
            "facts": { "F144": { "paper": "P23", "about": "Mirdex-large", "measure": "nDCG@10", "on": "Hux-Health",
                                 "setting": { "params": "default", "depth": 100, "without": "query expansion" },
                                 "value": "0.560", "shown": "0.560", "spans": [[9411, 9416]],
                                 "where": { "table": "P23/T3", "row": 3, "col": 1 } } } },
  "runs": { "run1": { "N": {
      "output": { "qid": "d12", "status": "answered", "values": ["0.010"], "...": "see ResearchOutput" },
      "score": { "outcome": "fsc", "right": true, "supported": true, "trap": "", "scope_violation": false, "pool": null,
                 "family": "cross_table", "status": "answered", "values": ["0.010"], "names": [], "calls": 1, "turns": 1,
                 "text": "0.010 = 0.560 [w/o query expansion; nDCG@10; P23/T3/r4c2] - 0.550 [Tevada; ...] (absolute)." },
      "cited": [ { "paper": "P23", "start": 9411, "end": 9416 }, { "paper": "P23", "start": 8529, "end": 8534 } ],
      "considered": [],
      "shown": [ { "id": "P23/T2", "paper": "P23", "start": 8321, "end": 8828 }, { "id": "P23/T3", "paper": "P23", "start": 9219, "end": 9426 } ] } } } }
```

## ResearchOutput (one arm-N output; also what the live API returns)

The same object is stored under `runs.<run>.<arm>.output` for the arms `N`, `F`, `S`, `N1`, and returned by the
live endpoint: `GET /api/research/ask/{id}` -> `{ "id", "status", "seconds", "question", "result"?: ResearchOutput,
"error"? }` (type `LiveAsk` in `bundle.ts`). **The live `result` comes straight from the backend with Python
offsets.** Before rendering it, call

```ts
const out = toJsOffsets(live.result, { P23: paperP23.text })   // texts: paper id -> PaperFile.text
```

It returns a copy in which every object that has `paper`, `start` and `end` got JS offsets (this covers
`evidence`, `result.used`, `result.considered`, `result.closest`). It throws when a paper's text is missing, so
load the papers named in `evidence` first. Saved outputs in this bundle are already converted: do not convert twice.

| field | what |
|---|---|
| `qid`, `question` | |
| `mode` | `"execute"` (code computes the answer from pointed-at cells: `N`, `N1`) or `"free"` (the model writes it: `F`, `S`) |
| `version` | agent version, e.g. `investigate-v6` |
| `status` | `answered`, `qualified` (holds only with a stated limit), `several` (more than one value fits), `tie`, `none` (the papers do not give it), `exhausted` (ran out of turns), `error` |
| `qualified` | boolean |
| `sentence` | the answer in words |
| `values`, `names` | the answer as data (strings) |
| `evidence` | **cited spans**: `[{ ref, paper, start, end, whole_table? }]`; `ref` is a cell `P23/T3/r4c2`, a number in a paragraph `P4/p17#2` or a paragraph `P4/p17`. A `whole_table` entry is not counted as a citation by the scorer |
| `turns` | number of turns used |
| `trace` | `[{ turn, note, calls: [{ call, result, compute? }] }]`: per turn the model's one-line note and its tool calls; `call` is the JSON the model sent (`tool`: `search`, `find`, `outline`, `read`, `raw`, `compute`, `answer`), `result` the text code gave back, `compute` the id (`k1`, ...) of a computation |
| `seen` | ids of the objects shown to the model in full (start context, `read`, `raw`): **shown** |
| `searches` | `[{ tool, query? / text? / all?, paper, kind?, hits: [ids] }]`; the first one (`tool: "start"`) is the code-made start context |
| `computes` | `{ k1: { status, sentence, problems } }`: every computation, also the failed ones |
| `result` | the accepted final result (below) |
| `cost` | `{ steps, total: { requests, calls, prompt_tokens, completion_tokens, cache_hits? }, model_seconds }` |
| `seconds` | wall time |

`result` (mode `execute`): `status`, `sentence`, `values`, `names`, `op` (`value`, `difference`, `extreme`,
`filter`, `count`, `list`, `trend`, `points`, `none`, `combined`), and
- `checks`: `[{ check, ok, detail }]`, the checks code ran before it accepted the answer;
- `used`: the cells the answer rests on (**cited**), each a cell record `{ ref, paper, obj, value, shown, start,
  end, part, unit, row, col, label, texts, group, head, marks, notes, caption, loose }`; for `op: "points"` (a
  descriptive answer) each entry is a quote instead: `{ ref, paper, start, end, quote }`;
- `considered`: cell records of every candidate of a whole-column computation (**considered**; only `extreme`,
  `filter`, `count`, `list`, `trend`);
- `set_aside`: rows left out with a reason, `[{ row, label, why, by }]` (`by` is `"model"` or `"code"`); these have
  a row id (`P24/T2/r8`), no span;
- `dismissed`: second reports of the same thing that were not used, `[{ ref, said, why }]`;
- `unresolved`: rows that could not be decided, `[{ row, label, why, numbers, raw, proof? }]`; `could_change`;
  `also_about_this`: `[{ table, why_not }]`;
- for `op: "none"`: `reason`, `bounded`, `terms`, `inspected`, `holders`, `unread_holders`, `closest` (cell records).

In mode `free` `result` only repeats `status`, `qualified`, `sentence`, `values`, `names` with empty `used` and
`checks`. A crashed question has only `qid`, `question`, `status: "error"`, `sentence`, `values`, `names`,
`evidence`, `turns`, `cost`, `seconds`.

```json
{ "qid": "d28", "mode": "execute", "version": "investigate-v6", "status": "answered", "qualified": false,
  "sentence": "Second-highest of 7 candidates: 0.565 [Tevada; Lod-Args > MRR@10; P24/T2/r3c5]. Next: ...",
  "values": ["0.565"], "names": ["Tevada"],
  "evidence": [ { "ref": "P24/T2/r3c5", "paper": "P24", "start": 5987, "end": 5992 } ],
  "turns": 1,
  "trace": [ { "turn": 1, "note": "Table 2 column c5 (Lod-Args > MRR@10) holds the values. Rows r8-r10 are tuned ...",
               "calls": [ { "call": { "tool": "compute", "op": "extreme", "direction": "max", "position": 2,
                                      "scope": { "papers": ["P24"] },
                                      "select": [ { "table": "P24/T2", "column": "c5", "rows": "all",
                                                    "except": { "r8": "rows labelled tuned use parameters tuned on the validation queries" } } ] },
                            "result": "k1 status ok: Second-highest of 7 candidates: 0.565 [Tevada; ...]", "compute": "k1" },
                          { "call": { "tool": "answer", "use": "last" }, "result": "answer accepted" } ] } ],
  "seen": ["P24/T2", "P24/T3", "P24/p1", "P24/p11", "P24/p3"],
  "searches": [ { "tool": "start", "query": "In \"Do Reported Gains Hold? ...", "paper": ["P24"], "hits": ["P24/T2", "P24/p11"] } ],
  "computes": { "k1": { "status": "ok", "sentence": "Second-highest of 7 candidates: ...", "problems": [] } },
  "result": { "op": "extreme", "status": "answered", "qualified": false, "values": ["0.565"], "names": ["Tevada"],
              "checks": [ { "check": "ids exist", "ok": true, "detail": "" } ],
              "used": [ { "ref": "P24/T2/r3c5", "paper": "P24", "obj": "P24/T2", "value": "0.565", "shown": "0.565",
                          "start": 5987, "end": 5992, "row": "r3", "col": "c5", "label": "Tevada", "head": "Lod-Args > MRR@10" } ],
              "considered": [ { "ref": "P24/T2/r7c5", "paper": "P24", "value": "0.590", "start": 6701, "end": 6706, "label": "Mirdex-large" } ],
              "set_aside": [ { "row": "P24/T2/r8", "label": "Tevada (tuned)",
                               "why": "rows labelled tuned use parameters tuned on the validation queries", "by": "model" } ],
              "unresolved": [], "dismissed": [], "candidates": 7, "whole_columns": true, "could_change": [],
              "sentence": "Second-highest of 7 candidates: ..." },
  "cost": { "total": { "requests": 1, "calls": 1, "prompt_tokens": 10574, "completion_tokens": 1004 } }, "seconds": 20.3 }
```

## scores/<set>.json

| field | what |
|---|---|
| `set`, `questions`, `gold_file` | |
| `outcome_order` | the outcome keys in display order |
| `types` | question type -> number of questions |
| `runs` | `{ <run>: the run's scores.json }` (only its `gold` path is made repo-relative) |
| `summary` | per arm, over the runs that arm has: `runs` (their names) and `{mean, min, max}` for every outcome, every type x outcome, and cost. With one run the three numbers are equal |
| `funnel` | OPTIONAL, see below. Screens must work when it is absent |

A run's scores (`runs.<run>`): `gold`, `questions`, `arms.<arm>`: `outcomes` (outcome -> count), `cost`
(`calls`, `hits` = cache hits, `tin`, `tout` = tokens in / out), `median_seconds`, `tags` (`scope_violation`,
`trap:<name>` -> count), `pool_shown` (`"6/6"`: rankings and lists answered right where the evidence held every
candidate), `by_family`, `by_type` (type -> outcome -> count), `questions` (qid -> score row, as in the question
file).

`summary.<arm>`: `runs`, `outcomes` (every key of `outcome_order` -> `{mean, min, max}`), `by_type` (type ->
outcome -> `{mean, min, max}`), `cost` (`calls`, `hits`, `tin`, `tout`, `median_seconds` -> `{mean, min, max}`).

```json
{ "set": "dev2", "questions": 33, "gold_file": "data/seed/webis100/questions/dev.gold.json",
  "outcome_order": ["fsc", "right_unsupported", "right_unflagged", "wrong", "wrong+q", "unsupported", "abstained", "abstained_ok", "gave_up", "error"],
  "types": { "lookup": 16, "effect": 6, "best": 6, "list": 3, "trend": 2 },
  "runs": { "run1": { "gold": "data/seed/webis100/questions/dev.gold.json", "questions": 33,
      "arms": { "N": { "outcomes": { "fsc": 32, "gave_up": 1 }, "cost": { "calls": 77, "hits": 0, "tin": 848183, "tout": 83997 },
                       "median_seconds": 40.5, "tags": {}, "pool_shown": "6/6",
                       "by_type": { "lookup": { "fsc": 16 }, "list": { "gave_up": 1, "fsc": 2 } }, "by_family": { "cross_table": { "fsc": 1 } },
                       "questions": { "d12": { "outcome": "fsc", "right": true, "supported": true } } } } } },
  "summary": { "N": { "runs": ["run1"], "outcomes": { "fsc": { "mean": 32, "min": 32, "max": 32 } },
                      "by_type": { "lookup": { "fsc": { "mean": 16, "min": 16, "max": 16 } } },
                      "cost": { "calls": { "mean": 77, "min": 77, "max": 77 } } } } }
```

### funnel (optional, arm N only; the display is not settled and this field may change or go)

`funnel`: `{ arm: "N", stages: [{key, label}], runs: { <run>: { questions, left_out, counts, facts } } }`.

The unit is one gold answer fact. `counts` gives, per stage key, how many facts reached it **and every stage before
it** (so the numbers only fall). `facts` lists each fact with its own yes/no per stage (not cumulative), so a
screen can show where one fact was lost. `questions` = questions that are followed; `left_out` = questions that
are not: those whose gold is "nothing to report" (no answer fact to follow) and descriptive questions (gold `kind`
`points`), which the scorer judges by words in the cited passages, not by facts.

| stage key | a fact counts when | read from |
|---|---|---|
| `gold` | it is a gold answer fact | gold file `answer_facts` |
| `written` | it is printed in a paper (has a span) | `facts.jsonl` `printed` and `spans` |
| `shown` | its span lies inside an object the agent was shown in full | output `seen` (object ids, turned into spans by the structure reader `backend/evqa/research/structure.py`) |
| `considered` | its span lies inside a cell or row the final result names in any role | output `result.used`, `result.considered`, `result.closest` (spans), `result.dismissed` (cell refs), `result.set_aside`, `result.unresolved` (row ids) |
| `cited` | its span lies inside a cited span | output `evidence` without `whole_table` entries (the scorer's rule) |
| `right` | the scorer judged the answer of its question right | score row `right` |

What cannot be read from the files and is therefore NOT in the funnel: what the model looked at in previews
(search hits are stored as object ids, but a preview shows only part of an object), and cells of computations
that were not the accepted final one (`computes` keeps their sentence, not their cells). When a question has
`alternatives` (several fact sets carry the answer), the funnel follows the one fact set the agent got furthest
with, as the scorer accepts any of them.

```json
"funnel": { "arm": "N",
  "stages": [ { "key": "gold", "label": "gold answer facts" }, { "key": "written", "label": "written in a paper" } ],
  "runs": { "run1": { "questions": 27, "left_out": 6,
                      "counts": { "gold": 46, "written": 46, "shown": 46, "considered": 39, "cited": 37, "right": 37 },
                      "facts": [ { "qid": "d05", "fact": "F628", "paper": "P32", "written": true, "shown": true,
                                   "considered": true, "cited": false, "right": true } ] } } }
```

How to read the example: in d05 the question does not say which setting is meant; the agent gave the plain value
and set the two other gold values aside with a reason, which the scorer accepts as right. So a fact can be "not
cited" in a right answer. The seven facts lost before `considered` all belong to d10, the one question where the
agent ran out of turns.

## audit.json

| field | what |
|---|---|
| `reader_audit` | `{ source, date, tables, readers }`: does a table reader give back each printed table number as the generator built it |
| `reader_audit.readers.<name>` | `research` (the reader the agent uses) and `compiler` (the older reader): `cells` and `cells_in_damaged_rows` (verdict -> count), `tables` (verdict -> count of tables by their worst cell), `features` (`[{ feature, correct, flagged, silent }]`), `reasons` (`[{ reason, n }]`) |
| `hidden_row` | `{ status, note, variants }`; `status` is `"run"` or `"not run yet"` |

Verdicts: `correct`; `flagged` (the reader says it cannot vouch for the cell: broken row, unread cell);
`silent` (the reader shows a normal cell but value, header, label or group is wrong). For rows the generator
damaged on purpose `flagged` is the right verdict. One cell counts under every feature its table has.

`hidden_row.variants` (empty when not run): `[{ name, folder, date, questions, picked, scores }]`; `name` is
`"cut"` (the shown table says rows are missing) or `"silent"` (nothing says so); `picked` is qid -> `{table,
hidden_row, family}`; `scores` has the shape of a run in `scores/<set>.json` with arms such as `N-cut`, `S-cut`.
A result folder counts as "run" only when the gold facts stored with it are the facts of today's `facts.jsonl`;
results from an older corpus are reported in `note` and not exported.

```json
{ "reader_audit": { "source": "runs/research/audit/audit.json", "date": "2026-12-09T00:12", "tables": 296,
    "readers": { "research": { "cells": { "correct": 4488 }, "cells_in_damaged_rows": { "flagged": 16 },
                               "tables": { "correct": 276, "flagged": 4 },
                               "features": [ { "feature": "continued", "correct": 552, "flagged": 8, "silent": 0 } ],
                               "reasons": [ { "reason": "flagged: broken row", "n": 16 } ] } } },
  "hidden_row": { "status": "not run yet", "variants": [],
                  "note": "runs/research/controlled: results are from an older corpus (116 of 116 gold facts differ from facts.jsonl)" } }
```
