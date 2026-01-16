# Sonderix Backend

![CI Status](https://img.shields.io/badge/CI-passing-success?style=flat-square)
![Coverage](https://img.shields.io/badge/coverage-85%25-green?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue?style=flat-square)
![License](https://img.shields.io/badge/license-Proprietary-red?style=flat-square)

**Sonderix Backend** is an enterprise-grade, modular REST API built to power the Sonderix SaaS platform. It features a hardened authentication system, subscription billing, and a resilient event-driven architecture.

---

## ⚡ Quick Start

Prerequisites: **Node.js v20+**, **Docker**, and **pnpm**.

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env

# 3. Start infrastructure (Postgres, Redis, Jaeger)
docker compose up -d

# 4. Initialize database (Migrate & Seed)
pnpm run db:migrate:dev
pnpm run db:seed:dev

# 5. Start the development server
pnpm run dev
```

The API will be available at `http://localhost:8000/api/v1`.
Swagger documentation is available at `http://localhost:8000/api-docs`.

---

## 🏗️ Architecture

This project implements **Hexagonal Architecture (Ports & Adapters)** to isolate business logic from infrastructure concerns.

```mermaid
graph TD
    Client["Client / Frontend"] -->|HTTP| Router["Web Layer (Express)"]
    Router -->|DTO| Controller["Adapters"]
    Controller -->|Domain Objects| Service["Application Layer"]
    Service -->|Interfaces| Repository["Data Access Layer"]
    Repository -->|SQL| DB[("PostgreSQL")]
    Service -->|Jobs| Queue["Infrastructure (BullMQ)"]
```

### Core Technology Stack

- **Runtime:** Node.js, TypeScript
- **Framework:** Express.js (with `tsyringe` for Dependency Injection)
- **Data:** Prisma ORM, PostgreSQL, Redis
- **Async:** BullMQ (Message Queues)
- **Observability:** OpenTelemetry, Prometheus, Pino Logger
- **Billing:** Stripe

---

## 📚 Documentation

We follow the **[Diátaxis](https://diataxis.fr/)** framework for documentation.

| Type            | Description                                                   | Location                                                    |
| :-------------- | :------------------------------------------------------------ | :---------------------------------------------------------- |
| **Tutorials**   | Learning-oriented lessons for beginners.                      | [📂 docs/tutorials/README.md](docs/tutorials/README.md)     |
| **Guides**      | Problem-oriented recipes (e.g., "How to add a migration").    | [📂 docs/guides/README.md](docs/guides/README.md)           |
| **Reference**   | Information-oriented technical specs (Env vars, Error codes). | [📂 docs/reference/README.md](docs/reference/README.md)     |
| **Explanation** | Understanding-oriented architectural deep dives.              | [📂 docs/explanation/README.md](docs/explanation/README.md) |
| **ADRs**        | Architecture Decision Records (The "Why" behind decisions).   | [📂 docs/adr/README.md](docs/adr/README.md)                 |

---

## 🤝 Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct, branching strategy, and the process for submitting pull requests.

## 📄 License

**Proprietary & Confidential.**
Copyright © 2026 Sonderix. All Rights Reserved.
Unauthorized copying of this file, via any medium, is strictly prohibited.
