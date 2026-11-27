# Contributing

Thanks for helping! FloatVideo is free and donation-supported. Contributions must keep it that way: no ads, tracking, accounts or paid features.

## Setup

```bash
pnpm install
pnpm exec playwright install chromium   # for browser tests
pnpm dev                                # then load dist/chrome-mv3-dev unpacked in Chrome
```

## Before opening a pull request

- Run `pnpm verify`. It must pass.
- Add or update tests. Unit tests go in `tests/unit`. Browser tests go in `tests/e2e` and use local fixtures from `tests/fixtures`.
- Keep in-page code free of frameworks and cheap: no polling and no full-DOM scans on mutations.
- Don't insert HTML from strings into pages (ESLint enforces this). Validate every message.
- Record notable design choices in `docs/DECISIONS.md`.
- Record **observed** site results in `docs/COMPATIBILITY.md`. Never mark something as working without testing it.

## Adding a site adapter

Create `src/adapters/<site>/<site>Adapter.ts` implementing `SiteAdapter`, register it in `src/adapters/SiteAdapterRegistry.ts`, add unit tests, and record manual results in the compatibility matrix.

## Scope

FloatVideo stays focused on video multitasking. The following will not be accepted:

- downloading;
- bypassing DRM;
- blocking ads;
- screen capture;
- cloud sync;
- AI features;
- paid features.
