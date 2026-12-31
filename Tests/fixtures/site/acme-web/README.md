# acme-web

The web console for Acme: sign in, browse users, upload files.

## Local setup

```sh
npm install
npm run dev
```

## Tests

```sh
npm test            # every suite
npm test -- auth    # suites whose name contains "auth"
```

The runner in `scripts/test.mjs` loads `tests/*.test.ts` directly, so there is no build step.
