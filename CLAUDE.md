# TapTurf app: rules for Claude sessions

Read AGENTS.md (Expo rules) first.

- Never change the TapTurf website (repo lonkarabhishek/turfer), its Supabase database or its Vercel projects. Read them only. Backend changes are proposals for the owner.
- The app must keep running in Expo Go: add only libraries Expo Go bundles (`npx expo install`). Anything needing a development build is a question for the owner first.
- API base is https://www.tapturf.in (tapturf.in redirects). Only the anon Supabase key, never the service key.
- Plain TypeScript logic from the website's `tapturf-next/lib/` (cricket, board, umpire, tools) may be copied in, with a note of the source commit.
- Run `npm run check` before committing. End each session with `npm run publish:update -- "<summary>"` and a short note: done, next, how to open on the phones.
- Writing style for the owner: plain English, no em dashes.
