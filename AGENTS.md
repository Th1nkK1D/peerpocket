# Peerpocket

## Structure

The project is monorepo managed by bun

- /app is main frontend app using react, Tanstack Router, Tanstack Form, MUI, Tailwind, and Tinybase
- /server is the backend based on bun
- /libs is a shared functions
- /tests contain playwright e2e tests for each route

## Rules

- Use MUI component and related styling https://mui.com/material-ui/llms.txt
- Prefer Tailwind class over custom CSS
- Always use tab for indent
- Always name new file using kebab-case
- Do not edit routeTree.gen.ts directly, it is auto generated
- Before changing or clearing a user or group store in `localStorage` directly, call `closeStores` from `app/src/stores/sync-store.ts`, otherwise the open store writes its old data back
- After finishing any task, run the following commands in the project root
  - Check type with `bun run check`, all errors and warnings must be fixed
  - Lint with `bun run lint`, all errors and warnings must be fixed
  - Any changes to the user-side functionality should add/update corresponded e2e tests in /tests
- E2e tests are expensive: only run them with `bun run test` for a large change or before committing, not after every small edit. All tests must be passed before committing
- Before starting a dev server (or any other server, e.g. `vite preview`), check whether one is already running on ports 8000 (app) and 3000 (relay), e.g. with `ss -tln`. If it is, use it instead of starting another; `bun run test` reuses it too
- Human will get in the loop and edit some file along the way. If you spot it, please respect those changes
- Write commit messages as a single concise conventional commit subject line, without a body
