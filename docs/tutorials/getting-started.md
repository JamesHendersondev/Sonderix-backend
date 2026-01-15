# Tutorial: Getting Started

This guide walks you from zero to a running local environment.

## Prerequisites

- **Node.js:** v20.x (LTS)
- **Docker Desktop:** Latest stable (for PostgreSQL and Redis)
- **Git:** v2.40+

## 1. Setup

1.  **Clone the repository**

    ```bash
    git clone https://github.com/HenryHendersonDev/Sonderix-backend.git
    cd Sonderix-backend
    ```

2.  **Install dependencies**

    ```bash
    pnpm install
    ```

3.  **Configure environment**

    ```bash
    cp .env.example .env
    ```

    _Note: The default values in `.env.example` are pre-configured to work with the Docker services defined in `compose.yml`._

4.  **Start Infrastructure**

    ```bash
    docker compose up -d
    ```

    This spins up PostgreSQL (Port 5432), Redis (Port 6379), and Jaeger (Port 16686).

5.  **Initialize Database**
    ```bash
    pnpm run db:migrate:dev
    pnpm run db:seed:dev
    ```
    This applies the Prisma schema and creates default admin users.

## 2. Running the App

We run the API and the Worker as separate processes.

**Terminal 1: The API**

```bash
pnpm run dev
```

- Server listens on `http://localhost:3000`
- Swagger docs at `http://localhost:3000/api-docs`

**Terminal 2: The Worker**

```bash
pnpm run worker
```

- Processes background jobs (Emails, Stripe Webhooks).

## 3. Verification

Run the health check to ensure everything is connected:

```bash
curl http://localhost:3000/api/v1/healthz
```

You should see: `{"code":"HEALTH_CHECK_OK", ...}`.

---

[⬅️ Back to Tutorials Index](./README.md)
