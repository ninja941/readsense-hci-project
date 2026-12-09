# ReadSense

ReadSense is a small HCI project that makes PDF reading a little more supportive. It watches for signs that someone may be finding a paragraph difficult, such as rereading, highlighting, searching, or spending a long time on it. When that happens, it can show a small help card next to the paragraph.

The app also has a built-in assistant for simplifying text, summarising sections, defining terms, and answering “what does this mean?” questions.

## Run the project

You need Node.js 18 or newer.

```bash
git clone https://github.com/ninja941/readsense-hci-project.git
cd readsense-hci-project
node server.js
```

Then open http://localhost:8765 in your browser. You can try it with the included `sample_paper.pdf`.

## Using Gemini

The app works without an API key, but it uses a simple local fallback for the assistant. To use Gemini responses, create a `.env` file in the project folder and add:

```env
GEMINI_API_KEY=your-key-here
PROVIDER=gemini
```

Restart `node server.js` after saving the file. The `.env` file is ignored by Git, so your key will not be uploaded to GitHub.

## Quick demo

1. Open the sample PDF.
2. Move the Sensitivity slider to the right.
3. Highlight a few words in one paragraph.
4. Select different words in the same paragraph.

After a moment, the “Need help with this?” card should appear. The Dashboard tab shows the reading signals and difficulty score behind the cue.

## Project files

- `public/index.html` — the main interface
- `server.js` — local server and AI-provider connection
- `public/sample_paper.pdf` — sample document for testing

This is a prototype made for exploring adaptive reading support, not a finished research product.

## GitHub

https://github.com/ninja941/readsense-hci-project
