# ReadSense (local version)

An adaptive PDF reader that watches reading behavior (time on a paragraph, revisits, scrolling back,
selections, highlights, searches), estimates difficulty with a transparent weighted score, and offers
optional help beside the paragraph. A "Why?" button shows which behaviors triggered a cue.

## Run it
You need Node.js 18 or newer (https://nodejs.org).

    cd ReadSense_local
    node server.js

Then open http://localhost:8765 and click **Open PDF** (try `public/sample_paper.pdf`).
Everything works offline; pdf.js is bundled in `public/vendor/`.

## Turn on the AI assistant (optional)
Without a key, the assistant uses a small local rule-based fallback (a glossary of ~50 terms plus
extractive summaries). With a key, Simplify / Summary / Define terms / Clarify are written by an LLM
using the paper's text as context. The easiest option is to paste your key after `OPENAI_API_KEY=` in
the local `.env` file, then start (or restart) the server. That file is ignored by Git. You can also
provide an OpenAI (GPT) key or an Anthropic (Claude) key through the shell:

    export OPENAI_API_KEY=sk-...               # Mac/Linux, GPT
    node server.js

Windows PowerShell:  `$env:OPENAI_API_KEY="sk-..."; node server.js`

Optional: `OPENAI_MODEL` (default `gpt-6.2-sol`), `PORT` (default 8765). Anthropic also works:
`ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`). If both keys are set, OpenAI is
used; set `PROVIDER=anthropic` to force Claude. The key stays on your machine: the server listens on
127.0.0.1 only and forwards requests to the provider. When you click an assistant button, the selected
passage and the start of the paper are sent to that provider.

## Files
- `server.js`       tiny dependency-free server and API proxy
- `public/index.html` the whole app (HTML, CSS, JS)
- `public/vendor/`  pdf.js 3.11.174 (Apache-2.0)
- `public/sample_paper.pdf` a short demo paper

## How the cue works
Score = sum(weight x signal) over six signals, each scaled 0 to 1. A cue appears when the score passes a
threshold (1.5 by default, adjustable with the Sensitivity slider) AND at least two kinds of signal agree,
with a 30-second cooldown between cues. Rating a cue "Not needed", or dismissing it, raises the threshold
for the rest of the session. The Dashboard tab shows live signals, difficult sections, assistance history,
and a JSON session log for study analysis.

## Limits
Paragraph detection uses a layout heuristic (can fail on complex or two-column layouts). Weights and
threshold are hand-set and not validated. The study has not been run.

## When does the cue appear?
For each paragraph the app keeps six signals, each scaled 0 to 1 and multiplied by a weight:

| Signal | What counts | Weight |
|---|---|---|
| Time on section | time spent beyond the expected reading time (about 0.33 s per word); idle time and hidden tabs are ignored | 1.4 |
| Revisits | leaving the paragraph for 1.5 s or more and coming back (up to 2 returns count) | 1.0 |
| Selections | distinct text selections (up to 2) | 1.0 |
| Searches | search queries that match the paragraph (up to 2) | 0.8 |
| Scroll-back | reversing scroll direction on the paragraph, or returning to it from the opposite direction (up to 3) | 0.7 |
| Highlights | highlighted passages (up to 2) | 0.6 |

A cue appears when ALL of these hold: Adaptive mode is on; the score is at least the threshold (1.5 by
default, moved by the Sensitivity slider and by your "Not needed" feedback); at least two kinds of signal
are at 40% strength or more; at least 30 seconds have passed since the last cue; and the paragraph has not
already been dismissed. Example: scrolling away from a paragraph and back three times gives about 1.7
(revisits 1.0 + scroll-backs 0.7), so the cue appears on the third return.

## Code structure (public/index.html)
The app is one file. Main parts, in order:
- **Loading:** `load`, `buildBlocks` read the PDF with pdf.js, draw each page, and split text into paragraph-sized sections.
- **Signals:** the scroll, selection, and search handlers, and `tick` (runs every 250 ms: finds the paragraph at the reading line, counts time and revisits).
- **Scoring:** `signals`, `evalB`, `thr` compute the weighted score and decide whether to show the cue.
- **Layout and cue:** `layout` places the cue card in the margin (wide window) or above the paragraph (narrow window); `dismiss`, `cueFb` handle × and "Useful / Not needed".
- **Explainability:** `whyHtml` builds the "Why was this flagged?" breakdown.
- **Assistant:** `run` and the `TASK` prompts call Claude (through `/api/explain` locally); `simplify`, `summary`, `terms` are the local fallback.
- **Dashboard and log:** `dash`, `meter`, and the session-log button (JSON of sections, assists, and timestamped events).

`server.js` serves `public/` and forwards assistant requests to the Anthropic API using your key.
