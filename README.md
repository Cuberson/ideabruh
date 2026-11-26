# VentureForge — Startup Idea Generator

A single-page web application for generating structured startup concepts by applying three selectable ideation strategies (**Micro-Niche Problem**, **Common Large-Scale Problem**, and **"X for Y" Adaptation**) with token-by-token streaming from local Ollama (`llama3.1:8b-instruct-q4_K_M`), **OpenRouter**, or server-side cloud fallback.

## Quick Start (Local Full-Stack)

1. Optional — run [Ollama](https://ollama.com) locally on `http://localhost:11434`:

```bash
ollama pull llama3.1:8b-instruct-q4_K_M
OLLAMA_ORIGINS="*" ollama serve
```

2. Optional — configure `OPENROUTER_API_KEY` in your `.env` (see `.env.example`) for OpenRouter routing.

3. Install dependencies and start the development server:

```bash
npm install && npm run dev
```

4. Open `http://localhost:3000`.

## GitHub Pages Deployment

The repository includes `.github/workflows/deploy-gh-pages.yml` to test, typecheck, build with `VITE_BASE_PATH="/<repo>/"`, and deploy the static bundle to GitHub Pages on pushes to `main`.

1. Enable **GitHub Pages** (`Source: GitHub Actions`) in your repository settings.
2. Push to `main` (or trigger **Deploy to GitHub Pages** manually via `workflow_dispatch`).
3. When using the static GitHub Pages build with a local LLM, start Ollama with `OLLAMA_ORIGINS="*"` or grant **Local Environment & Permissions** in **Settings** to scan local runtimes or load a local project `.env` (kept strictly in session memory).

## Scripts

- `npm run dev` — Starts the Express + Vite full-stack server on port `3000`.
- `npm run build` — Builds the production client bundle into `dist/`.
- `npm run lint` — Runs strict TypeScript typechecking (`tsc --noEmit`).
- `npm test` — Runs unit tests with Node's native test runner via `tsx --test`.

## Routes

- `/` — Startup Idea Generator with strategy toggles, optional context (`<= 500` chars), streaming markdown output, structured IdeaCards, and Copy Prompt.
- `/history` — Paginated history of the last 20 generations persisted in `localStorage` with search and strategy filtering.
- `/settings` — Model & provider configuration (Ollama, OpenRouter, Auto), permission-gated local program/model/key detection, light/dark theme toggle, and IndexedDB cached prompt templates.
