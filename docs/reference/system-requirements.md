# System Requirements

This document outlines the software and hardware requirements for running the Sonderix Backend in development and production environments.

## Software Dependencies

### Runtime

- **Node.js:** V22.x (LTS) or higher.
- **Package Manager:** pnpm v9.x or higher.

### Infrastructure (Backing Services)

These services are required. In development, they are provided via `docker-compose`.

- **PostgreSQL:** Version 16.x
  - _Extensions:_ None currently required.
- **Redis:** Version 7.x
  - _Configuration:_ Persistence enabled (`appendonly yes`) recommended for production.
  - _Modules:_ No special modules (like RedisJSON) required.

## Hardware Recommendations (Production)

### Application Container

- **CPU:** 1 vCPU minimum (2 recommended for high throughput).
- **RAM:** 512MB minimum (1GB recommended).
- **Disk:** Stateless (logs should be streamed to stdout/stderr).

### Database (PostgreSQL)

- **Storage:** SSD recommended.
- **RAM:** 1GB minimum.

## Network Requirements

- **Outbound Access:** The application requires outbound internet access to communicate with:
  - Stripe API (`api.stripe.com`)
  - Cloudinary (`api.cloudinary.com`)
  - Google OAuth (`accounts.google.com`)
  - SMTP Provider (Port 587 or 465)
  - OpenTelemetry Collector (if configured externally)
