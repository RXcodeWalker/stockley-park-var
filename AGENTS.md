# Repository Agent Instructions

## Hackatime Tracking (Required Every Session & Sub-Agent)

This repository tracks coding time in Hackatime via the workspace lifecycle hook at `.agents/hooks.json` and `.agents/scripts/hackatime-hook.py`.

1. **Always verify Hackatime is active** at the start of every new session opened in this repository:
   - Confirm `~/.wakatime/hook_state.json` is updating and `~/.wakatime/hook.log` has no errors.
   - If a session started before hooks were loaded or `~/.wakatime.cfg` / `wakatime-cli` was missing, run a quick verification call against `.agents/scripts/hackatime-hook.py` (which self-bootstraps from `HACKATIME_API_KEY`).
2. **Whenever delegating to a sub-agent**, include instructions for the sub-agent to verify/emit genuine Hackatime heartbeats via `.agents/scripts/hackatime-hook.py` at the start and end of its coding work if the parent session started before hooks were loaded.
3. **Never leak secrets**: never print, echo, log, or commit `HACKATIME_API_KEY` or `~/.wakatime.cfg`.
4. **Never fabricate time**: only send real heartbeats for active coding work in this repository.

## Git & Shipping Conventions

- Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `style:`, `perf:`, `docs:`, `chore:`), keeping one logical change per commit.
- Always run `npx tsc --noEmit && npm run build` before finishing a coding session.
- Do not overwrite `README.md` with AI-authored prose claiming to be human-written; provide an outline or checklist for the user to write in their own words.
