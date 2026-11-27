# Gaj — hands-free voice naap book

Work in progress. Full README lands in build step 10.

## Run

```
docker compose up
```

Then open http://localhost:8080. There are **no environment variables** — no `.env`, no keys.

## Tests

```
npx vitest run
```

127 tests passing: an 84-case parser fixture table (`src/domain/parser.test.ts`) plus
42 number-parsing checks.
