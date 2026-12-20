# CLAUDE.md: SCA Tracker

Personal React app for logging SCA rapier bouts at events. Also Kevin's practice project for spec-driven development and for rebuilding modern React skills, so explain non-obvious React/TS choices briefly as you go.

## Spec first

- `SPEC.md` is the source of truth: scope, acceptance criteria, data model, build plan (section 7), decisions (section 8).
- Work one build-plan task at a time. Before coding a task, restate which acceptance criteria it covers.
- If a change needs something the spec doesn't say, or contradicts it, stop and propose a spec edit first. Don't silently expand scope (out-of-scope list is in section 3).
- When a task is done, tick its acceptance criteria in `SPEC.md`.

## Stack and commands

- React 19 + TypeScript (strict) + Vite. Vitest + React Testing Library (jsdom). oxlint, Prettier.
- `npm run dev` · `npm run build` · `npm run lint` · `npm run test:run` · `npm run format`
- `npm run events` regenerates `src/data/events.json` from the vault calendar. `npm run preview` serves the production build; the service worker (offline) only runs there, not in dev.
- Before calling a task done: `npm run lint`, `npm run test:run` and `npm run build` all pass.

## Conventions

- Logic (stats, parsing, import validation, storage) in plain TS modules with unit tests; components stay thin.
- Each acceptance criterion gets a test where practical; query by role/label (accessible) in component tests.
- Mobile first, one-handed use; labeled inputs.
- Ask before adding any dependency.
- Git: commit at the end of each task when Kevin asks; small, descriptive messages.
