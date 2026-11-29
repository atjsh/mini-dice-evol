# How proposals work

Modelled on [Swift Evolution](https://github.com/swiftlang/swift-evolution/blob/main/process.md), cut down for a small team.

## What a proposal is

One decision that can be accepted and implemented on its own. A proposal may be long; it is not split to fit a size.

## Lifecycle

| Status | Meaning |
|---|---|
| **Draft** | Being written. May change freely. |
| **Awaiting review** | Complete enough to decide on. |
| **Accepted** | Decided. Implementation may start. |
| **Implemented** | Shipped. The header links the implementation. |
| **Returned for revision** | Reviewed and sent back with questions. |
| **Rejected** | Considered and declined. The file stays as the record. |
| **Withdrawn** | Pulled by its author. |

A proposal moves forward when every item under its **Open questions** is answered in the text. Changing the `Status` line is the decision.

## Rules

- Files are `proposals/NNNN-short-name.md`, referred to as `MD-NNNN`. A file is never renamed; its title may change.
- The header lists what the proposal **depends on**. Do not implement a proposal before its dependencies are accepted.
- Start from [`proposals/0000-template.md`](proposals/0000-template.md). Only Summary and Design are mandatory. Leave out any section that would be empty.
- Use the words in the [glossary](glossary.md). A new term is added there first.
- Cite v1 behaviour by its row in [MD-0001](proposals/0001-v1-rule-parity.md), for example `MD-0001 L4`, not by restating it.
- Prefer a table, numbered steps or a diagram to a paragraph. No paragraph over three sentences.
- A changed decision is a new revision of the same file, noted under **Revisions**. A reversed decision is a new proposal that names the old one.

## Diagrams

Every diagram is generated. The build needs Node.js, pnpm and an installed Google Chrome, which it drives to measure text and render the PNGs. Edit the spec in `diagrams/src/specs/`, then:

```sh
cd diagrams/src
pnpm install
node build.mjs            # all diagrams
node build.mjs land-order # one diagram
```

The build writes `diagrams/<name>.svg` and a 2× `diagrams/<name>.png`, and fails if text overlaps, leaves the canvas, straddles a border or sits under an arrow. Words that explain a diagram belong in a step table under the figure, keyed by the numbers on the arrows.

Screens of the live demo are captured, not drawn: build the demo, then run `node capture.mjs` (all) or `node capture.mjs screen-phone` (one) in `diagrams/src`. Captures change slightly on every run, so rerun them only when a screen changes.
