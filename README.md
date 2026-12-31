# Lexora — AI-Powered Personal English Learning Platform

Lexora is a personal English improvement platform built with **React, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons**, and **DeepSeek AI** (proxied securely through **Cloudflare Workers** so your API key is never exposed in frontend code or GitHub repositories).

## Features
- **Progress Dashboard**: Live study-time tracking, streaks, XP, weekly activity charts, grammar topic accuracy charts, adaptive Personal Learning Plan, and Weakness Detection.
- **AI English Tutor**: Streaming DeepSeek conversation with quick prompts, voice read-aloud, and optional Easy English / native-language explanations (Kannada, Tamil, Telugu, Malayalam, Hindi, or English-only default).
- **Grammar Practice**: 9 core topics (Tenses, Articles, Prepositions, Subject-Verb Agreement, Active/Passive, Direct/Indirect, Modal Verbs, Conditionals, Sentence Structure) across Beginner, Intermediate, and Advanced levels + AI question generation.
- **Vocabulary Builder**: Word of the Day, IPA & audio pronunciation, simple English definitions + memory clues, SM-2 spaced repetition flashcards, personal collection, daily quiz, and AI word lookup.
- **Writing Studio**: Casual, Professional, Academic, and Email modes with side-by-side comparison, explanations, readability score, and vocabulary upgrades.
- **Speaking Lab**: 6 real-life scenarios using browser Speech-to-Text (`SpeechRecognition`) and Text-to-Speech (`speechSynthesis`), with clear distinction between transcript-based feedback and acoustic pronunciation scoring.
- **Reading Room**: Stories, news, conversations, and business passages with vocabulary saving, complex sentence breakdowns, summaries, and comprehension quizzes.
- **Daily Challenge**: Daily 5 vocab + 5 grammar + 1 writing + 1 speaking challenge.
- **10 Smart Tools**: Sentence Rewriter, Sentence Explainer, Confusing Word Pairs, Common Mistakes, Idioms & Phrases, Phrasal Verbs, English Journal, Learning Plan, Weakness Detection, and 5-Min Quick Practice.
- **Offline Resilience & Local Backup**: All modules work even when the AI proxy is offline, and all data persists in `localStorage` with JSON Export/Import.

---

## Security Architecture
GitHub Pages serves static files only—anything bundled into frontend JavaScript is public.
Therefore:
1. **Frontend** (`src/`) contains **no API keys** and never stores API keys in `localStorage`. It talks only to `VITE_AI_PROXY_URL`.
2. **Cloudflare Worker** (`worker/`) stores `DEEPSEEK_API_KEY` as an encrypted server-side secret and proxies requests with CORS restrictions.

---

## Local Development

### 1. Frontend
```bash
npm install
cp .env.example .env
npm run dev
```

### 2. Cloudflare Worker (Local Proxy)
```bash
cd worker
npm install
cp .dev.vars.example .dev.vars
# Put your real DeepSeek key inside worker/.dev.vars (gitignored)
npm run dev
```
Ensure `.env` has `VITE_AI_PROXY_URL=http://localhost:8787`.

---

## Deploying to Production

### Step 1: Deploy the Cloudflare Worker Proxy
1. Authenticate Wrangler:
   ```bash
   cd worker
   npm install
   npx wrangler login
   ```
2. Add your DeepSeek API key as a server-side secret:
   ```bash
   npx wrangler secret put DEEPSEEK_API_KEY
   ```
3. Update `ALLOWED_ORIGIN` in `worker/wrangler.toml` to include your GitHub Pages origin (e.g., `https://<your-username>.github.io`).
4. Deploy:
   ```bash
   npm run deploy
   ```
5. Copy the deployed Worker URL (e.g. `https://lexora-deepseek-proxy.<subdomain>.workers.dev`).

### Step 2: Deploy Frontend to GitHub Pages
1. Push this repository to GitHub (`main` branch).
2. In your GitHub repository go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Go to **Settings → Secrets and variables → Actions → Variables** and create a **Repository Variable** named:
   - `VITE_AI_PROXY_URL` = `https://lexora-deepseek-proxy.<subdomain>.workers.dev`
   *(Note: this is the public Worker URL, NOT your DeepSeek API key.)*
4. Push to `main` (or trigger **Actions → Deploy Lexora to GitHub Pages** manually).
