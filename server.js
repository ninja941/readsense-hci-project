// ReadSense local server: serves the app and (optionally) proxies explanation requests to OpenAI, Claude, or Gemini.
// No dependencies. Requires Node 18+. Configure a key in .env, then run: node server.js
const http = require('http'), fs = require('fs'), path = require('path');

// Load optional local settings without adding a dependency. Environment variables
// already set by the shell take precedence over values in .env.
function loadLocalEnv(file) {
  try {
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match) continue;
      const [, name, rawValue] = match;
      let value = rawValue.trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      if (process.env[name] === undefined) process.env[name] = value;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('Could not read .env:', err.message);
  }
}
loadLocalEnv(path.join(__dirname, '.env'));

const PORT = process.env.PORT || 8765;
const OAI_KEY = process.env.OPENAI_API_KEY || '';
const ANT_KEY = process.env.ANTHROPIC_API_KEY || '';
// A Gemini key is normally stored in GEMINI_API_KEY. Recognize a Google-style
// key in the older OpenAI field too, so an existing local setup keeps working.
const GEMINI_KEY = process.env.GEMINI_API_KEY || (OAI_KEY.startsWith('AIza') ? OAI_KEY : '');
// If more than one key is set, choose explicitly with PROVIDER=openai|anthropic|gemini.
const PROVIDER = (process.env.PROVIDER || (GEMINI_KEY ? 'gemini' : OAI_KEY ? 'openai' : ANT_KEY ? 'anthropic' : '')).toLowerCase();
const KEY = PROVIDER === 'openai' ? OAI_KEY : PROVIDER === 'anthropic' ? ANT_KEY : PROVIDER === 'gemini' ? GEMINI_KEY : '';
const MODEL = PROVIDER === 'openai' ? (process.env.OPENAI_MODEL || 'gpt-6.2-sol') : PROVIDER === 'anthropic' ? (process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5') : (process.env.GEMINI_MODEL || 'gemini-2.5-flash');
const BASE = PROVIDER === 'openai' ? (process.env.OPENAI_BASE_URL || 'https://api.openai.com') : PROVIDER === 'anthropic' ? (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com') : (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com');
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.pdf': 'application/pdf', '.txt': 'text/plain' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/health') return json(res, 200, { ok: !!KEY, provider: KEY ? PROVIDER : null, model: KEY ? MODEL : null });
  if (url.pathname === '/api/explain' && req.method === 'POST') {
    if (!KEY) return json(res, 503, { error: 'No API key set for the selected provider' });
    let body = ''; for await (const c of req) { body += c; if (body.length > 40000) return json(res, 413, { error: 'Too large' }); }
    try {
      const { input } = JSON.parse(body);
      if (typeof input !== 'string' || !input) return json(res, 400, { error: 'Bad request' });
      let text;
      if (PROVIDER === 'openai') {
        const r = await fetch(BASE + '/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + KEY },
          // max_completion_tokens also covers hidden reasoning tokens on GPT-5/6 models, so leave headroom
          body: JSON.stringify({ model: MODEL, max_completion_tokens: 2000, messages: [{ role: 'user', content: input }] })
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return json(res, 502, { error: (d.error && d.error.message) || 'OpenAI API error' });
        text = (d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
        if (!text) return json(res, 502, { error: 'OpenAI returned an empty response' });
      } else if (PROVIDER === 'anthropic') {
        const r = await fetch(BASE + '/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: MODEL, max_tokens: 700, messages: [{ role: 'user', content: input }] })
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return json(res, 502, { error: (d.error && d.error.message) || 'Claude API error' });
        text = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      } else if (PROVIDER === 'gemini') {
        const r = await fetch(BASE + '/v1beta/models/' + encodeURIComponent(MODEL) + ':generateContent', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: input }] }], generationConfig: { maxOutputTokens: 700 } })
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return json(res, 502, { error: (d.error && d.error.message) || 'Gemini API error' });
        text = (d.candidates || []).flatMap(c => (c.content && c.content.parts) || []).map(p => p.text || '').join('');
        if (!text) return json(res, 502, { error: 'Gemini returned an empty response' });
      } else {
        return json(res, 500, { error: 'Unknown provider: ' + PROVIDER });
      }
      return json(res, 200, { text });
    } catch (e) { return json(res, 500, { error: String(e.message || e) }); }
  }
  // static files
  let p = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`ReadSense running at http://localhost:${PORT}`);
  const label = PROVIDER === 'openai' ? 'GPT' : PROVIDER === 'anthropic' ? 'Claude' : PROVIDER === 'gemini' ? 'Gemini' : 'AI';
  console.log(KEY ? `${label} assistant ON (model: ${MODEL})` : 'No API key set for the selected provider: assistant uses the simple local fallback.');
});
