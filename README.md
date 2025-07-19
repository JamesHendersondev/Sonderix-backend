# Sonderix Backend

> 🚧 **Status:** This project is under active development. The core foundation, tooling, and quality-assurance systems are complete. Feature development is the next phase.

The backend platform for the Sonderix authentication and billing service, built with a modern, scalable architecture.

---

## Local Development

### Prerequisites

-   [Node.js](https://nodejs.org/) (v20.x or higher)
-   [npm](https://www.npmjs.com/)
-   [Docker](https://www.docker.com/) & [Docker Compose](https://docs.docker.com/compose/)

### Core Setup

1.  **Install Dependencies**
    ```bash
    npm install
    ```

2.  **Configure Environment**
    *   Create your local environment file by copying the example:
        ```bash
        cp .env.example .env
        ```
    *   Update the `.env` file with your specific credentials, especially for the database.

3.  **Start Services**
    *   The local database (PostgreSQL) and cache (Redis) are managed via Docker. Once the `docker-compose.yml` is finalized, you will start them with:
        ```bash
        docker-compose up -d
        ```

4.  **Run Database Migrations**
    *   After the database service is running, apply the schema:
        ```bash
        npm run db:migrate:dev
        ```

5.  **Run the Development Server**
    *   This command starts the application with hot-reloading.
        ```bash
        npm run dev
        ```

---

## License

This project is proprietary and `UNLICENSED`.