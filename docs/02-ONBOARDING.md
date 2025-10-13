# Developer Onboarding Guide

Welcome to the Sonderix backend. This guide walks you from zero to productive contributor, covering tooling, workflows, and the collaboration guardrails that keep the codebase healthy.

## Prerequisites

| Tool            | Version              | Notes                                                                                                         |
| --------------- | -------------------- | ------------------------------------------------------------------------------------------------------------- |
| Node.js         | 20.x LTS             | Required for parity with production and CI. Install via nvm, fnm, or a system package that supports corepack. |
| npm             | Bundled with Node 20 | Corepack-enabled installs work out of the box. We pin dependencies via `package-lock.json`.                   |
| Docker Desktop  | Latest stable        | Provides the local PostgreSQL and Redis services. Docker Compose V2 is sufficient.                            |
| Git             | 2.40+                | Needed for partial clones, commit signing, and worktree management.                                           |
| Make (optional) | 4.x+                 | Some contributors prefer `make` wrappers. Scripts are optional but may speed up repetitive tasks.             |

> macOS users: install dependencies using Homebrew (`brew install node@20 git`) then enable Docker Desktop. Linux users should ensure the Docker daemon is configured to start automatically.

## First-Time Setup

1. **Clone the repository**

   ```bash
   git clone https://github.com/HenryHendersonDev/Sonderix-backend.git
   cd Sonderix-backend
   ```

   Configure remote tracking (`origin`) and verify `git status` returns a clean tree.

2. **Install dependencies**

   ```bash
   npm install
   ```

   This installs Node dependencies and runs any `postinstall` scripts (e.g., Prisma client generation).

3. **Provision environment variables**

   ```bash
   cp .env.example .env
   ```

   Open `.env` and confirm every value matches your local intent. Defaults point to the Docker Compose services. Never commit `.env`; Git ignores it by default.

4. **Bootstrap local services**

   ```bash
   docker compose up -d
   ```

   This starts PostgreSQL and Redis containers. If the command fails, ensure Docker Desktop is running and that no local services occupy the default ports (5432, 6379).

5. **Apply the database schema**

   ```bash
   npm run db:migrate:dev
   ```

   Prisma runs pending migrations against the development database. Run this anytime you pull schema changes from `main`.

6. **Seed development data**

   ```bash
   npm run db:seed:dev
   ```

   Seeds create an admin user (email and password pulled from `.env`) and fixture data required for billing and authentication tests.

7. **Smoke-test the HTTP API**
   ```bash
   npm run dev
   ```
   The API boots on `http://localhost:3000`. Hit `GET /healthz` to confirm the service is wired correctly, then stop the process (`Ctrl+C`) until you are ready for feature work.

## Daily Development Workflow

- **Start services:** Ensure Docker containers are running (`docker compose ps`). Restart them if your machine slept or rebooted.
- **Run the API server:** `npm run dev` launches the Express server with hot reload. The command watches TypeScript files and re-builds them on change.
- **Run the worker:** `npm run worker` starts the BullMQ worker. Keep this running in a second terminal when working on jobs or authentication flows that enqueue email.
- **Run tests:** `npm test` executes the entire Vitest suite once. Use `npm run test:watch` for TDD cycles. Tests assume PostgreSQL and Redis are available.
- **Type checking:** `npm run typecheck` runs `tsc --noEmit` for a clean TypeScript pass. CI enforces this, but running it locally catches regressions earlier.
- **Linting and formatting:** `npm run lint` and `npm run format:check` are available if you want manual feedback. Husky hooks run both on staged files pre-commit.

## Working With Environment Files

- `.env` holds developer-specific values. `.env.test` feeds the automated test runner. `.env.example` mirrors the required keys for new environments.
- After editing `.env`, restart the API server so configuration changes take effect.
- Secrets that match production values must be stored in your secure vault (1Password, Bitwarden) rather than copied into `.env`. Use placeholders locally.

## Git Conventions

- **Branching:** Branch names follow `<type>/<short-description>` (e.g., `feat/add-password-rotation`). Target `main` for pull requests.
- **Commit messages:** Use Conventional Commit headers. Example: `feat(auth): enforce rate limiting on login`. The commit message hook will reject invalid prefixes.
- **Pull requests:** Prefer smaller PRs (under 400 LOC changed). Include a summary, testing notes, and any follow-up tasks in the PR description template.
- **Rebasing:** Rebase on top of `main` prior to opening a PR. Avoid merge commits inside feature branches to keep history linear.

## Tooling Checklist

- **VS Code settings:** Install the recommended extensions from `.vscode/extensions.json`. They align formatting, linting, and Prisma schema syntax.
- **ESLint:** Runs via `npm run lint`. If you see unfamiliar rules, search the codebase for examples before muting or editing the rule.
- **Prisma Studio:** `npx prisma studio` opens a GUI for inspecting local data. Useful for debugging onboarding flows and verifying seeds.
- **Playground requests:** The repository includes `templates/requests` for REST clients (e.g., HTTPie, Thunder Client). Update them when adding new endpoints.

## Troubleshooting

- **Docker refuses to start:** Run `docker system prune` to clear stale resources, then retry `docker compose up -d`.
- **Prisma migration fails:** Check that your local database is reachable (`psql -h localhost -U postgres`). If schema drift occurs, reset with `npm run db:reset:dev` (drops and re-seeds).
- **Worker jobs stuck in waiting:** Ensure the worker process is running with the same `.env` values. Inspect Redis queues via the BullMQ dashboard (`npm run queues:ui` if installed).
- **Port already in use:** Another process is bound to 3000 or 3001. Identify it (`lsof -i :3000`) and stop or reconfigure the conflicting service.

With these steps you should be ready to run the stack end-to-end and start contributing features or fixes.
