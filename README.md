# Sonderix Backend

The backend platform for the Sonderix authentication and billing service.

---

## Local Development Setup

### Prerequisites

- [Node.js](https://nodejs.org/) (v20.x or higher)
- [npm](https://www.npmjs.com/)
- [Docker](https://www.docker.com/) & [Docker Compose](https://docs.docker.com/compose/)

### Instructions

1.  **Install Dependencies**

    ```bash
    npm install
    ```

2.  **Setup Environment**

    ```bash
    cp .env.example .env
    ```

    _Update the `.env` file with your database credentials._

3.  **Start Services**
    _This command starts the PostgreSQL and Redis containers._

    ```bash
    docker-compose up -d
    ```

4.  **Run Database Migrations**

    ```bash
    npm run db:migrate:dev
    ```

5.  **Start the Development Server**
    ```bash
    npm run dev
    ```

The server will be running at `http://localhost:3000` (or the port specified in your `.env` file).

---

## License

This project is `UNLICENSED`.
