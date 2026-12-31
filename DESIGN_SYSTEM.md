# Lexora — Design System & Architecture Plan

## 1. Visual Identity & Design Tokens
Lexora combines the clarity of **Linear**, the calm reading/writing focus of **Notion**, the actionable feedback clarity of **Grammarly**, the daily momentum of **Duolingo**, and the speaking focus of **ELSA Speak**.

### Color System
| Token | Light Mode | Dark Mode | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | `#0B0F17` | Soft neutral canvas |
| `--bg-surface` | `#FFFFFF` | `#131A26` | Elevated rounded cards & sidebar |
| `--bg-subtle` | `#F1F5F9` | `#1B2434` | Nested panels, code/IPA pills, hover states |
| `--border-default` | `#E2E8F0` | `#263248` | Subtle hairline card & input borders |
| `--text-primary` | `#0F172A` | `#F1F5F9` | High-contrast body and headings |
| `--text-muted` | `#64748B` | `#94A3B8` | Secondary labels and hints |
| `--accent-primary` | `#4F46E5` | `#6366F1` | Primary CTA, active navigation, focus rings |
| `--accent-emerald` | `#10B981` | `#34D399` | Correct answers, mastery, AI live badge |
| `--accent-amber` | `#F59E0B` | `#FBBF24` | Streaks, Word of the Day, XP highlights |
| `--accent-rose` | `#F43F5E` | `#FB7185` | Grammar corrections & weakness alerts |

### Typography & Spacing
- **UI Font**: Inter / system geometric sans (`14px`–`15px` body, `24px`–`30px` headings)
- **Editorial Reading Font**: Georgia / Source Serif 4 (`17px`, `line-height: 1.75`) for reading comprehension passages
- **Monospace**: JetBrains Mono / UI monospace for IPA pronunciation & metrics
- **Radius**: `16px` (`rounded-2xl`) cards, `12px` (`rounded-xl`) buttons/inputs, `9999px` status pills

### Responsive Layout Breakpoints
- **Desktop (`>= 1024px`)**: Persistent collapsible sidebar (`256px`), multi-column dashboard & side-by-side writing diff
- **Tablet (`768px–1023px`)**: Compact sidebar or slide-over drawer, 2-column adaptive grids
- **Mobile (`< 768px`)**: Top app bar with slide-out navigation drawer + single-column touch-friendly cards

## 2. Secure Architecture (GitHub Pages + Cloudflare Workers)
- **Frontend (`src/`)**: React + TypeScript + Vite + Tailwind CSS + Recharts + Lucide Icons, using `HashRouter` for zero-404 GitHub Pages routing.
- **Persistence (`src/services/storageService.ts`)**: Versioned `localStorage` state (progress, streaks, SM-2 vocab cards, quiz history, writing drafts, journal entries, weakness stats, preferences) with JSON export/import. **API keys are never stored in frontend code or `localStorage`.**
- **AI Service Layer (`src/services/aiService.ts`)**:
  - Streams SSE chunks from `VITE_AI_PROXY_URL/api/chat` and requests structured JSON from `VITE_AI_PROXY_URL/api/structured`.
  - Gracefully handles rate limits, network failures, timeouts, and unconfigured proxy URLs with built-in offline learning data & local heuristics so the entire platform remains usable 100% of the time.
- **Cloudflare Worker Proxy (`worker/`)**:
  - Holds `DEEPSEEK_API_KEY` exclusively as a Cloudflare Worker secret (`wrangler secret put DEEPSEEK_API_KEY`).
  - Validates CORS origins (`ALLOWED_ORIGIN`), validates payloads, forwards streaming/JSON requests to `https://api.deepseek.com/chat/completions`, and handles rate-limit responses cleanly.
