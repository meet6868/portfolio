# Meet Ghelani · Portfolio

Live: **https://meet6868.github.io/portfolio/**

A hand-built static site (HTML, CSS and vanilla JS, no build step), hosted on GitHub Pages.

- **Three themes**, each based on a DESIGN.md from [awesome-design-md](https://github.com/VoltAgent/awesome-design-md): Midnight (Linear), Terminal (OpenCode) and Editorial (Claude). Visitors switch with the dots in the nav, or open a link like `?theme=terminal`.
- **Live hero animation:** a consistent-hash ring that replicates keys to 3 nodes, fails a node, and shows sloppy quorum and hinted handoff (based on the Dynamo KV project).
- **"Ask my AI" chat:** visitors ask questions about Meet. It uses the free [Pollinations](https://pollinations.ai) LLM API straight from the browser, with no server. If the service is busy, it answers from a built-in knowledge base.

## Files

| File | What it holds |
|------|---------------|
| `index.html` | Page content: hero, about, experience, education, achievements, skills, contact |
| `data.js` | Project list, used by the Projects grid and the chat assistant |
| `style.css` | Styles and the three theme palettes |
| `main.js` | Theme switcher, project cards and filters, scroll effects |
| `ring.js` | Hero hash-ring animation |
| `chat.js` | Chat assistant: system prompt, API call, offline fallback |

## Editing

- Add or change a project in `data.js`. The grid and the chatbot both update.
- Other profile facts for the chatbot are in `PROFILE` in `chat.js`.
- For more reliable AI answers, set `PUBLISHABLE_KEY` in `chat.js` to a free Pollinations publishable key (`pk_…`) from https://enter.pollinations.ai.

Preview locally: `python3 -m http.server` and open http://localhost:8000.
