# Contributing to Sonderix

Thank you for your interest in contributing! We follow a strict set of guidelines to ensure code quality and stability.

## 1. Branching Strategy

We use **Trunk-Based Development** with short-lived feature branches.

- **`main`**: The production-ready branch. Always deployable.
- **Feature Branches**: Named `feat/description`, `fix/issue-id`, or `chore/task`.
  - _Example:_ `feat/user-avatar-upload`
  - _Example:_ `fix/login-race-condition`

## 2. Commit Messages

We enforce **Conventional Commits**. Your commit message must look like this:

- `feat(auth): add rate limiting to login route`
- `fix(billing): correct stripe webhook signature check`
- `docs: update api reference for v1`

**Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`.

## 3. Pull Request Process

1.  **Create a Branch:** From `main`.
2.  **Write Code:** Ensure you stick to the style guide (Prettier/ESLint will help).
3.  **Write Tests:**
    - **Unit Tests:** Required for all new Services and Utilities.
    - **Integration Tests:** Required for all new Repositories.
    - **E2E Tests:** Required for new API endpoints.
4.  **Verify:** Run `npm run verify` locally. This runs linting, type-checking, and tests. **If this fails, do not open a PR.**
5.  **Open PR:** Target `main`. Provide a clear description of changes.

## 4. Coding Standards

- **No `console.log`:** Use the `logger` from `@/lib/logger`.
- **No Magic Numbers:** Use constants.
- **Strict Typing:** No `any`. Define interfaces/types for everything.
- **Errors:** Always throw `AppError` with a code from `ErrorCodes`.
