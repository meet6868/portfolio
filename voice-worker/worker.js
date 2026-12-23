/* Voice + chat proxy for the portfolio's "Ask my AI" assistant (Cloudflare Worker).

   The site is static, so the Sarvam API key cannot live in the page. This worker keeps it as a
   secret (SARVAM_API_KEY) and exposes three small endpoints to the site only:

     POST /chat   { system, messages }                      -> { reply }
     POST /voice  multipart: audio, system, history (JSON)  -> { transcript, lang, reply, emotion, audio, format }
     POST /tts    { text, lang?, emotion? }                 -> { audio, format, lang }
     GET  /       health check                              -> { ok, key }

   Flow for a voice question: Sarvam speech-to-text (detects the language) -> Sarvam chat model
   (answers as Meet, in the same language) -> Sarvam text-to-speech -> base64 MP3 back to the page.

   Setup: see voice-worker/README.md. */

const SARVAM = "https://api.sarvam.ai";
const CHAT_MODEL = "sarvam-105b-conversations"; // Sarvam's chat model for voice agents (no reasoning delay)
const STT_MODEL = "saaras:v4";
const TTS_MODEL = "bulbul:v3";
const SPEAKER = "shubh"; // bulbul:v3 voice; others include aditya, rahul, rohan, amit, kabir, varun

// only these pages may call the worker (your site + local testing)
const ALLOWED_ORIGINS = [
  /^https:\/\/meet6868\.github\.io$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
];

// cost guards: per visitor (IP) and for the whole worker instance
const LIMITS = { perMinute: 8, perDay: 60, globalPerDay: 1500, audioBytes: 2000000, ttsChars: 700 };

const TTS_LANGS = new Set(["bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"]);
const LANG_NAMES = {
  "hi-IN": "Hindi", "gu-IN": "Gujarati", "mr-IN": "Marathi", "bn-IN": "Bengali", "ta-IN": "Tamil", "te-IN": "Telugu",
  "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia", "ne-IN": "Nepali", "ur-IN": "Urdu", "en-IN": "English"
};

/* ---------- rate limiting (best effort, per worker instance) ---------- */
const hits = new Map();
let today = "", todayCount = 0;
function limited(ip) {
  const now = Date.now(), day = new Date(now).toISOString().slice(0, 10);
  if (day !== today) { today = day; todayCount = 0; hits.clear(); }
  if (todayCount >= LIMITS.globalPerDay) return "The voice assistant has reached its daily limit. Please try again tomorrow.";
  const h = hits.get(ip) || { minute: [], day: 0 };
  h.minute = h.minute.filter((t) => now - t < 60000);
  if (h.day >= LIMITS.perDay) return "You've reached today's limit for the assistant. Email me instead!";
  if (h.minute.length >= LIMITS.perMinute) return "That's a lot of questions at once. Please wait a few seconds.";
  h.minute.push(now); h.day++; todayCount++;
  hits.set(ip, h);
  return "";
}

/* ---------- helpers ---------- */
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });
}
function fail(message, status) { const e = new Error(message); e.status = status; return e; }

async function sarvam(env, path, init) {
  const headers = { ...(init.headers || {}), "api-subscription-key": env.SARVAM_API_KEY };
  const r = await fetch(SARVAM + path, { ...init, headers });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (!r.ok) {
    const msg = (data && data.error && data.error.message) || text.slice(0, 200) || "HTTP " + r.status;
    if (r.status === 402) throw fail("Sarvam credits are used up", 402);
    if (r.status === 401 || r.status === 403) throw fail("Sarvam rejected the API key", 502);
    if (r.status === 429) throw fail("Sarvam is busy, try again shortly", 429);
    throw fail("Sarvam error: " + msg, 502);
  }
  return data || {};
}

function cleanSystem(s) {
  s = String(s || "");
  // only the portfolio's own persona prompt is accepted, so the worker is not a general-purpose LLM
  if (!s.startsWith("You are Meet Ghelani")) throw fail("bad request", 400);
  return s.slice(0, 24000);
}

function cleanMessages(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  arr.slice(-14).forEach((m) => {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) return;
    const content = m.content.slice(0, 1500);
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += "\n" + content; // keep roles alternating
    else out.push({ role: m.role, content });
  });
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") throw fail("bad request", 400);
  return out;
}

// pick a TTS language from the script of the text
function guessLang(text) {
  const t = String(text);
  if (/[\u0A80-\u0AFF]/.test(t)) return "gu-IN";
  if (/[\u0900-\u097F]/.test(t)) return "hi-IN";
  if (/[\u0980-\u09FF]/.test(t)) return "bn-IN";
  if (/[\u0A00-\u0A7F]/.test(t)) return "pa-IN";
  if (/[\u0B00-\u0B7F]/.test(t)) return "od-IN";
  if (/[\u0B80-\u0BFF]/.test(t)) return "ta-IN";
  if (/[\u0C00-\u0C7F]/.test(t)) return "te-IN";
  if (/[\u0C80-\u0CFF]/.test(t)) return "kn-IN";
  if (/[\u0D00-\u0D7F]/.test(t)) return "ml-IN";
  return "en-IN";
}

// turn a markdown chat reply into text that sounds natural when read aloud
function speakable(text) {
  return String(text)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s*\n+\s*/g, ". ")
    .replace(/\.\s*\./g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/* ---------- Sarvam calls ---------- */
// tone of voice: the chat model starts a spoken reply with one of these tags, and the voice follows it
const EMOTIONS = {
  cheerful:   { pace: 1.08, pitch: 0.08,  loudness: 1.05, temperature: 0.75 },
  excited:    { pace: 1.15, pitch: 0.14,  loudness: 1.15, temperature: 0.85 },
  warm:       { pace: 1.0,  pitch: 0.04,  loudness: 1.0,  temperature: 0.7 },
  calm:       { pace: 0.95, pitch: 0,     loudness: 0.95, temperature: 0.55 },
  thoughtful: { pace: 0.92, pitch: -0.04, loudness: 0.95, temperature: 0.6 },
  apologetic: { pace: 0.94, pitch: -0.06, loudness: 0.9,  temperature: 0.6 }
};

// "[cheerful] Oh nice!" -> { emotion: "cheerful", text: "Oh nice!" }; stray tags anywhere are removed
function splitEmotion(text) {
  let emotion = "warm";
  const m = /^\s*\[([a-z]+)\]\s*/i.exec(text);
  if (m && EMOTIONS[m[1].toLowerCase()]) { emotion = m[1].toLowerCase(); text = text.slice(m[0].length); }
  text = text.replace(/\[(cheerful|excited|warm|calm|thoughtful|apologetic)\]\s*/gi, "").trim();
  return { emotion, text };
}

async function chat(env, system, messages, lang, voice) {
  let rules = "";
  if (voice) {
    rules += "\n\nYou are talking out loud with the visitor, like a friendly phone call, and your words will be spoken by a voice. " +
      "Sound like a real, warm person, not a bot: use contractions and short natural sentences, react to what they said " +
      "(for example \"Oh, good question!\" or \"Ha, fair enough.\") when it fits, and don't start every reply the same way. " +
      "Answer in 1 to 3 short sentences (under 55 words). Now and then, end with a short follow-up question. " +
      "Start your reply with exactly one tone tag that matches how you would say it: [cheerful], [excited], [warm], [calm], [thoughtful] or [apologetic]. " +
      "After the tag use plain text only: no markdown, lists, emojis, URLs or email addresses, and never read out links. " +
      "Only if the visitor asks where to find something or how to contact you, mention it in words (for example, the code is on my GitHub).";
  }
  if (lang && lang !== "en-IN" && LANG_NAMES[lang]) {
    rules += "\nThe visitor is speaking " + LANG_NAMES[lang] + ". Reply in " + LANG_NAMES[lang] + " in its native script, keeping technical terms in English.";
  } else {
    rules += "\nReply in the same language the visitor uses.";
  }
  const body = {
    model: CHAT_MODEL,
    messages: [{ role: "system", content: system + rules }].concat(messages),
    max_tokens: voice ? 300 : 500,
    temperature: voice ? 0.6 : 0.4
  };
  const data = await sarvam(env, "/v2/chat/completions", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  const raw = String((msg && msg.content) || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const out = splitEmotion(raw);
  if (!out.text) throw fail("empty reply", 502);
  return out;
}

async function tts(env, text, lang, emotion) {
  const spoken = speakable(text).slice(0, LIMITS.ttsChars);
  if (!spoken) throw fail("nothing to say", 400);
  const code = TTS_LANGS.has(lang) ? lang : lang === "ne-IN" ? "hi-IN" : guessLang(spoken);
  const base = { text: spoken, language_code: code, model: TTS_MODEL, speaker: SPEAKER, speech_sample_rate: 24000, output_audio_codec: "mp3" };
  const tone = EMOTIONS[emotion] || EMOTIONS.warm;
  let data;
  try {
    data = await sarvam(env, "/text-to-speech", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({}, base, tone))
    });
  } catch (e) {
    // if this voice model rejects a tone setting, fall back to the plain voice
    if (e.status !== 502) throw e;
    data = await sarvam(env, "/text-to-speech", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({}, base, { pace: tone.pace }))
    });
  }
  const audio = data.audios && data.audios[0];
  if (!audio) throw fail("no audio returned", 502);
  return { audio, format: "mp3", lang: code };
}

async function stt(env, file) {
  const form = new FormData();
  form.append("file", file, file.name || "speech.webm");
  form.append("model", STT_MODEL);
  form.append("mode", "transcribe");
  form.append("language_code", "unknown");
  const data = await sarvam(env, "/speech-to-text", { method: "POST", body: form });
  return { transcript: String(data.transcript || "").trim(), lang: data.language_code || "en-IN" };
}

/* ---------- router ---------- */
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.some((r) => r.test(origin));
    const cors = allowed ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    } : { "Vary": "Origin" };

    if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/") {
      return json({ ok: true, service: "portfolio voice assistant", key: Boolean(env.SARVAM_API_KEY) }, 200, cors);
    }
    if (req.method !== "POST") return json({ error: "not found" }, 404, cors);
    if (!allowed) return json({ error: "origin not allowed" }, 403, cors);
    if (!env.SARVAM_API_KEY) return json({ error: "SARVAM_API_KEY secret is not set on the worker" }, 500, cors);

    const tooMany = limited(req.headers.get("CF-Connecting-IP") || "unknown");
    if (tooMany) return json({ error: tooMany }, 429, { ...cors, "Retry-After": "20" });

    try {
      if (url.pathname === "/chat") {
        const body = await req.json();
        const out = await chat(env, cleanSystem(body.system), cleanMessages(body.messages), "", false);
        return json({ reply: out.text }, 200, cors);
      }

      if (url.pathname === "/voice") {
        const form = await req.formData();
        const audio = form.get("audio");
        if (!audio || typeof audio === "string") throw fail("no audio", 400);
        if (audio.size > LIMITS.audioBytes) throw fail("recording too long", 413);
        const system = cleanSystem(form.get("system"));
        let history = [];
        try { history = JSON.parse(form.get("history") || "[]"); } catch (e) { history = []; }

        const heard = await stt(env, audio);
        if (!heard.transcript) return json({ transcript: "", error: "I couldn't hear anything. Try again a little closer to the mic." }, 200, cors);
        const messages = cleanMessages((Array.isArray(history) ? history : []).concat([{ role: "user", content: heard.transcript }]));
        const out = await chat(env, system, messages, heard.lang, true);
        let speech = null;
        try { speech = await tts(env, out.text, heard.lang, out.emotion); } catch (e) { speech = null; }
        return json({
          transcript: heard.transcript, lang: heard.lang, reply: out.text, emotion: out.emotion,
          audio: speech ? speech.audio : null, format: speech ? speech.format : null
        }, 200, cors);
      }

      if (url.pathname === "/tts") {
        const body = await req.json();
        const out = await tts(env, String(body.text || "").slice(0, 3000), String(body.lang || ""), String(body.emotion || "warm"));
        return json(out, 200, cors);
      }

      return json({ error: "not found" }, 404, cors);
    } catch (e) {
      return json({ error: e.message || "server error" }, e.status || 500, cors);
    }
  }
};
