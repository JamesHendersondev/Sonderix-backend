# Developer Onboarding Guide
This guide provides all the necessary steps to set up and run the Sonderix backend on your local machine.

## Prerequisites
- **Node.js:** v20.x or higher (matching the `engines.node` constraint in `package.json`).
- **npm:** Bundled with the Node.js installer; no separate installation required.
- **Docker & Docker Compose:** Required to run the local PostgreSQL and Redis services that power the development environment.

## Local Setup Workflow
1. **Clone the Repository:** Fetch the source code onto your machine.
   ```bash
   git clone https://github.com/HenryHendersonDev/Sonderix-backend.git
   cd Sonderix-backend
   ```
2. **Install Dependencies:** Install the Node.js packages needed for development.
   ```bash
   npm install
   ```
3. **Configure Environment Variables:** Create your local `.env` file from the template.
   ```bash
   cp .env.example .env
   ```
   Open `.env` and review each entry. The defaults are pre-wired for the Docker services spun up below, so you can keep them as-is for your first run.
4. **Start Backend Services:** Launch PostgreSQL and Redis in the background.
   ```bash
   docker-compose up -d
   ```
5. **Apply Database Schema:** Apply all Prisma migrations against the local database.
   ```bash
   npm run db:migrate:dev
   ```
6. **Seed the Database:** Populate development fixtures, including an admin account and baseline data.
   ```bash
   npm run db:seed:dev
   ```
   The default administrator credentials come from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your `.env` file (`admin@example.com` / `change-me-strong-password`).

## Daily Workflow
Use these commands during day-to-day development to stay productive.

### Running the Application Server
```bash
npm run dev
```
Starts the Express API in watch mode with hot-reload support.

### Running the Background Worker
```bash
npm run worker
```
Boots the BullMQ worker in watch mode. Run this in a separate terminal so background jobs such as transactional emails continue processing.

### Running Tests
```bash
npm test
```
Executes the full Vitest suite (unit, integration, and end-to-end) once.

### Running Tests in Watch Mode
```bash
npm run test:watch
```
Opens the Vitest UI for interactive, real-time feedback while you iterate on code.

## Code Quality & Conventions
- The project enforces automated quality gates—linting, formatting, type-checking, and tests—so the codebase stays consistent across contributors.
- **Linting & Formatting:** ESLint and Prettier run automatically on each commit via Husky and `lint-staged`, so manual `lint` or `format` commands are rarely needed.
- **Commit Messages:** Follow the Conventional Commits standard (`feat:`, `fix:`, `docs:`, etc.). A Husky `commit-msg` hook validates the prefix before the commit is created.
