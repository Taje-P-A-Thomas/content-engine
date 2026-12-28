# Social Media Content Engine

![CI](https://github.com/Taje-P-A-Thomas/content-engine/actions/workflows/ci.yml/badge.svg)

Fill in a short brief (business, offer, audience, voice) and get ready-to-post content for up to six platforms at once: Instagram, Facebook, TikTok, LinkedIn, X, WhatsApp status, email and Google Ads. It can also plan a 7-day posting calendar and rewrite any piece on request.

Part of Tajé Thomas's AI portfolio. Powered by Claude.

**Live demo:** https://taje-content-engine.vercel.app  
**Portfolio pillar:** AI & Software Systems  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

![Screenshot](docs/screenshot.jpg)

## How it works

- Claude returns a structured content pack as structured output (a JSON schema), so each piece has a hook, body, call to action, hashtags and an image idea.
- Character counts are checked in code against each platform's limit (for example 280 for X, 90 for a Google Ads description) and over-limit pieces are flagged.
- Brand voices (friendly, professional, bold, playful, luxury, Caribbean warm) and presets for a barber, a solar company and a restaurant make it quick to demo.
- Past packs are saved in Postgres (Neon) and can be reopened.
- Posts are always ready to publish: an optional phone, WhatsApp or link field fills every call to action, and a check in code removes any leftover placeholder like [WHATSAPP NUMBER] (with no contact, the CTA reads "Send us a DM" style instead).

## Demo mode and shared interface

- **Works without a key.** `GET /api/ai-status` tells the page whether `ANTHROPIC_API_KEY` is set. Without it, the header shows "Demo mode", a short note explains that the AI steps are paused, and any AI button opens a friendly explanation instead of a bare error.
- **All 11 apps menu** in the header links every live demo in the portfolio.
- **Look and feel:** a slow-moving light in the hero, cards that fade in and light up under the pointer, phone-safe layouts, and a footer linking the other apps. The shared files are `public/ui.js` and the stylesheets `public/base.css`, `controls.css`, `visuals.css`, `status.css` and `footer-and-access.css`, loaded in that order.

## Quality pass (December 22, 2026)

Every page scores 99 to 100 in Google Lighthouse for performance, accessibility, best practices and SEO on phone and desktop. The font is self-hosted, each page has a description, share preview and its own icon, the app menu works by keyboard with a "Skip to the app" link, unknown addresses get a friendly 404 page, and `vercel.json` adds security headers.

## Run it locally

```bash
npm install
cp .env.example .env   # then add your ANTHROPIC_API_KEY
export $(grep -v '^#' .env | xargs)   # or set the variables another way
npm start
```

Open http://localhost:3005

## Settings

See `.env.example`. `ANTHROPIC_API_KEY` and `DATABASE_URL` are required.

## API

- `GET /api/meta`
- `POST /api/generate` {brief, platforms}
- `POST /api/calendar` {brief, platforms}
- `POST /api/rewrite` {text, instruction, platform, contact}
- `GET /api/history`, `GET /api/history/:id`
- `GET /health`

## Deploy

Import this repository into Vercel as a new project and leave **Root Directory** empty. Add `ANTHROPIC_API_KEY` (your Claude key) and `DATABASE_URL` (a Neon pooled connection string), then deploy. The app creates its own tables on the first visit. Optional: `CLAUDE_MODEL`, `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MIN`.

## Rebuild or extend it with Claude Code

`CLAUDE_CODE_PROMPT.md` has the prompt that describes this app, ready to paste into Claude Code.

## Built with

| | |
|---|---|
| **Languages** | JavaScript, HTML, CSS, SQL |
| **Tools** | Node.js 24, Express 5, Anthropic SDK (Claude API), Neon Postgres (pg), Vercel Functions, Claude structured outputs (JSON schema) |
| **Architecture** | Brief form → Express 5 API on Vercel Functions → Claude returns posts as structured JSON → length limits checked per platform in code → 7-day calendar → Neon Postgres |

## Checks

- `npm run lint`, `npm run typecheck` and `npm run format:check`: ESLint, the JSDoc type check (TypeScript) and Prettier
- `npm test`: unit tests, plus the end-to-end smoke test when `TEST_DATABASE_URL` points at an empty Postgres database (CI runs it on Postgres 16)

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
