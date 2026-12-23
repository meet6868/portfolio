# Meet Ghelani · Portfolio

Live: **https://meet6868.github.io/portfolio/**

A hand-built static site (HTML, CSS and vanilla JS, no build step), hosted on GitHub Pages.

- **Four themes**, each based on a DESIGN.md from [awesome-design-md](https://github.com/VoltAgent/awesome-design-md): Midnight (Linear), Terminal (OpenCode), Editorial (Claude) and Apple. Visitors switch with the dots in the nav, or open a link like `?theme=terminal`.
- **Interactive project deck in the hero:** six stacked cards that shuffle every few seconds, each a live demo. Pick one with the tabs; autoplay pauses on hover or interaction. Link straight to a demo with `?demo=agent|dynamo|p2p|rag|lm|shell`.
  - *Agent safety:* an agent action flows through policy retrieval, the monitor, a read-only check only when a fact is hidden, then a decision. Switch to Always-check to compare tool calls.
  - *Dynamo KV:* consistent-hash ring; click a node to kill it and watch sloppy quorum and hinted handoff.
  - *P2P:* parallel piece download with SHA-256 checks; click a peer to drop it.
  - *Legal RAG:* dense retrieval, then cross-encoder re-ranking moves the right GDPR clause to the top.
  - *Hindi/Nepali LM:* causal attention map, pretrained vs finetuned attention sink.
  - *POSIX shell:* a scripted session, then a pretend shell visitors can type into.
- **"Ask my AI" chat:** an AI answers visitors in the first person, as me. It uses the free [Pollinations](https://pollinations.ai) LLM API straight from the browser, with no server. If the service is busy, it answers from a built-in knowledge base.

## Files

| File | What it holds |
|------|---------------|
| `index.html` | Page content: hero, about, experience, education, achievements, skills, contact |
| `data.js` | Project list, used by the Projects grid and the chat assistant |
| `style.css` | Styles and the four theme palettes |
| `main.js` | Theme switcher, project cards and filters, scroll effects |
| `hero/deck.js` | Hero card deck: stacking, shuffle, tabs, autoplay |
| `projart.js` | Animated header for every project card (one small simulation per project; click to interact) |
| `isro.js` | Rocket-to-orbit mission animation on the ISRO experience card |
| `hero/*.js` | One file per demo scene (`kit.js` holds shared helpers) |
| `chat.js` | Chat assistant: system prompt, API call, offline fallback, Sarvam voice (mic + Listen) |
| `voice.js` | Hands-free "Talk to me" voice agent: Siri-style overlay, listens, detects when you stop talking, replies with emotion, loops |
| `assets/voice/` | Pre-recorded greetings (English and Hindi) so opening the voice agent costs nothing |
| `voice-worker/` | Cloudflare Worker that keeps the Sarvam key secret and calls speech-to-text, chat and text-to-speech |

## Editing

- Add or change a project in `data.js`. The grid and the chatbot both update.
- Other profile facts for the chatbot are in `PROFILE` in `chat.js`.
- For more reliable AI answers, set `PUBLISHABLE_KEY` in `chat.js` to a free Pollinations publishable key (`pk_…`) from https://enter.pollinations.ai.
- Voice assistant (Sarvam AI): deploy `voice-worker/worker.js` as a free Cloudflare Worker with your Sarvam key as the `SARVAM_API_KEY` secret, then set `VOICE_API` in `chat.js` to the worker's URL. Step-by-step guide: [voice-worker/README.md](voice-worker/README.md).

Preview locally: `python3 -m http.server` and open http://localhost:8000.
