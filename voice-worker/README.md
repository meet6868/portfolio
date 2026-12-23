# Voice assistant setup (Sarvam AI + Cloudflare Worker)

The chat on the site can listen and talk, using Sarvam AI for speech-to-text, the chat model and
text-to-speech. The Sarvam API key must stay secret, so it lives in a free Cloudflare Worker
(`worker.js` in this folder), not in the website's code.

```
visitor's mic → worker → Sarvam speech-to-text → Sarvam chat (answers as Meet) → Sarvam text-to-speech → visitor hears the reply
```

## 1. Create the worker (about 5 minutes, all in the browser)

1. Sign up at <https://dash.cloudflare.com/sign-up> (free plan, no card needed).
2. In the left menu open **Compute (Workers) → Workers & Pages** and click **Create** → **Start with Hello World!**.
3. Name it `meet-voice` and click **Deploy**.
4. Click **Edit code**, delete everything in `worker.js`, paste the whole content of this folder's `worker.js`, and click **Deploy**.

## 2. Add your Sarvam API key as a secret

1. Get the key from your Sarvam dashboard: <https://dashboard.sarvam.ai> → API keys.
2. In Cloudflare, open the `meet-voice` worker → **Settings** → **Variables and Secrets** → **Add**.
3. Type: **Secret**. Name: `SARVAM_API_KEY`. Value: your Sarvam key. Click **Deploy**.

Never paste the key into `chat.js`, `index.html` or any file in this repository: the site is public.

## 3. Check it

Open your worker's address, for example `https://meet-voice.<your-subdomain>.workers.dev`.
You should see:

```json
{"ok":true,"service":"portfolio voice assistant","key":true}
```

`"key": false` means the secret is missing or misnamed (it must be exactly `SARVAM_API_KEY`).

## 4. Connect the site

In `chat.js`, set the worker address (this address is not secret):

```js
var VOICE_API = "https://meet-voice.<your-subdomain>.workers.dev";
```

Commit and push. The chat then shows a microphone button, a "Listen" button on every reply, and
uses Sarvam for typed questions too (the old free model and the offline answers remain as backups).

## Settings you can change in `worker.js`

| Setting | Default | Meaning |
|---|---|---|
| `SPEAKER` | `shubh` | Bulbul v3 voice. Others: aditya, rahul, rohan, amit, kabir, varun, priya, neha, ritu… |
| `CHAT_MODEL` | `sarvam-105b-conversations` | Sarvam's chat model tuned for voice (fast, no reasoning delay) |
| `LIMITS.perMinute` / `perDay` | 8 / 60 | Requests allowed per visitor |
| `LIMITS.globalPerDay` | 1500 | Requests per day for the whole worker instance |
| `ALLOWED_ORIGINS` | your GitHub Pages site + localhost | Pages allowed to call the worker |

After changing `worker.js`, paste it into the Cloudflare editor again and click **Deploy**.

## Emotion

For spoken replies the chat model starts its answer with a tone tag (`[cheerful]`, `[excited]`, `[warm]`,
`[calm]`, `[thoughtful]`, `[apologetic]`). The worker removes the tag and sets the voice's pace, pitch,
loudness and expressiveness to match (see `EMOTIONS` in `worker.js`). The site also tints its voice orb by tone.

## Greetings

`assets/voice/greet-en.mp3` and `greet-hi.mp3` are generated once with this worker's `/tts` and served as
files, so opening the voice agent does not call Sarvam. If you change `SPEAKER`, generate them again.

## Cost notes

- Cloudflare Workers free plan: 100,000 requests a day. A voice question is one request.
- Sarvam bills per call (speech-to-text, chat, text-to-speech). Spoken replies are kept short and
  recordings are capped at 15 seconds to keep costs low. Check your balance in the Sarvam dashboard.
- The limits are best effort (kept in the worker's memory). For hard limits, keep a modest balance
  in your Sarvam account.
