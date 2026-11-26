# VentureForge — Startup Idea Generator

A single-page web application for generating structured startup concepts by applying three selectable ideation strategies (**Micro-Niche Problem**, **Common Large-Scale Problem**, and **"X for Y" Adaptation**) with token-by-token streaming from local Ollama (`llama3.1:8b-instruct-q4_K_M`) and server-side fallback support.

## Quick Start

1. Ensure [Ollama](https://ollama.com) is running locally on `http://localhost:11434` with the target model pulled:

```bash
ollama pull llama3.1:8b-instruct-q4_K_M
ollama serve
```

2. Install dependencies and start the development server:

```bash
npm install && npm run dev
```

3. Open `http://localhost:3000`.

## Scripts

- `npm run dev` — Starts the Express + Vite full-stack server on port `3000`.
- `npm run build` — Builds the production client bundle into `dist/`.
- `npm run lint` — Runs strict TypeScript typechecking (`tsc --noEmit`).
- `npm test` — Runs unit tests with Node's native test runner via `tsx --test`.

## Routes

- `/` — Startup Idea Generator with strategy toggles, optional context (`<= 500` chars), streaming markdown output, structured IdeaCards, and Copy Prompt.
- `/history` — Paginated history of the last 20 generations persisted in `localStorage` with search and strategy filtering.
- `/settings` — Ollama endpoint URL, model identifier, temperature, provider mode (`Auto` vs `Ollama Only`), light/dark theme toggle, and IndexedDB cached prompt templates.
