# Claude Code prompt: Social Media Content Engine

Paste everything below the line into Claude Code to rebuild this app from scratch, or open this folder in Claude Code and use it as the spec when you ask for changes.

---

Build a Node 20+ Express app: an AI social media content engine for small businesses.
- Frontend (plain HTML/CSS/JS): a brief form (business, offer, audience, call to action, voice, language notes, platforms) with presets, results as one card per platform with character count vs limit, copy buttons and quick rewrites, a 7-day calendar view, and history.
- Backend: POST /api/generate asks Claude for structured output (a JSON schema named content_pack) returning one piece per platform (hook, body, cta, hashtags, image_idea, plus a title for Google Ads). Validate platforms, max 6 per request. Check length limits in code and flag over-limit pieces. POST /api/calendar asks for structured output content_calendar (theme + 7 days). POST /api/rewrite rewrites one piece.
- Use @anthropic-ai/sdk with ANTHROPIC_API_KEY and CLAUDE_MODEL. Save history in Postgres (lib/store.js). Report content_generated, calendar_generated and content_rewritten to the dashboard. Rate limit, GET /health.
- Footer: "Designed and Developed by Tajé Pierre André Thomas · AI automation portfolio".

Project conventions:
- No frontend framework or build step. Static files are served from /public.
- Shared helpers live in lib/ (claude.js, store.js, ratelimit.js, dashboard.js) and the shared stylesheets in public/ (base.css, controls.css, visuals.css, status.css, footer-and-access.css). In the full portfolio they are copied from _shared/ by `npm run sync`, so edit them there.
- Deploys to Vercel as one Express function: server.js does `module.exports = app` and only calls app.listen when VERCEL isn't set. Static files live in public/ (served by Vercel's CDN). Data goes to Postgres (Neon) through lib/store.js and DATABASE_URL; no files are written at runtime.
- Write a smoke test that runs the app against a mock of the Claude Messages API (set ANTHROPIC_BASE_URL to the mock) so it can be tested with no API key.
- Keep demo data fictional. Never commit API keys.
