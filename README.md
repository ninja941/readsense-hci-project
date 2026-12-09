# ReadSense (local version)

An adaptive PDF reader that watches reading behavior (time on a paragraph, revisits, scrolling back,
selections, highlights, searches), estimates difficulty with a transparent weighted score, and offers
optional help beside the paragraph. A "Why?" button shows which behaviors triggered a cue.

**Repository:** https://github.com/ninja941/readsense-hci-project

## Quick start

You need [Node.js 18 or newer](https://nodejs.org).

```bash
git clone https://github.com/ninja941/readsense-hci-project.git
cd readsense-hci-project
node server.js
```

Then open http://localhost:8765 and click **Open PDF** (try `public/sample_paper.pdf`).
Everything works offline; pdf.js is bundled in `public/vendor/`.

## Turn on the AI assistant (optional)

Without a key, the assistant uses a small local rule-based fallback (a glossary of ~50 terms plus
extractive summaries). With a key, Simplify / Summary / Define terms / Clarify are written by an LLM
using the paper's text as context.

### Gemini (recommended)

Create or edit a local `.env` file in the project folder:

```env
GEMINI_API_KEY=your-gemini-api-key
PROVIDER=gemini
GEMINI_MODEL=gemini-2.5-flash
```

Restart the server after saving the file. The `.env` file is ignored by Git, so never paste keys into
source code or commit them.

### Other supported providers

OpenAI:

```env
OPENAI_API_KEY=your-openai-api-key
PROVIDER=openai
OPENAI_MODEL=gpt-6.2-sol
```

Anthropic:

```env
ANTHROPIC_API_KEY=your-anthropic-api-key
PROVIDER=anthropic
ANTHROPIC_MODEL=claude-sonnet-5-5
```

`PORT` defaults to `8765`. The server listens only on `127.0.0.1`. When you click an assistant button,
the selected passage and the beginning of the paper are sent to the chosen provider.

## Quick cue-card demo

1. Open `public/sample_paper.pdf`.
2. Set **Sensitivity** all the way right.
3. In one paragraph, select a few words and click **Highlight**.
4. Select different words in the same paragraph and wait about one second.

The cue card should appear beside that paragraph. If a cue appeared recently, wait for its 30-second
cooldown; if you dismissed a cue on that paragraph, use another paragraph.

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
- **Assistant:** `run` and the `TASK` prompts call the selected AI provider through `/api/explain`; `simplify`, `summary`, `terms` are the local fallback.
- **Dashboard and log:** `dash`, `meter`, and the session-log button (JSON of sections, assists, and timestamped events).

`server.js` serves `public/` and forwards assistant requests to Gemini, OpenAI, or Anthropic using a local API key.
