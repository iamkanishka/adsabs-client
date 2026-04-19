# Changelog

All notable changes to `adsabs-client` are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.0] — 2026-04-18

### Added

- **`AdsClient`** root client with 13 service namespaces.
- **`SearchService`** — `/search/query`, `/search/bigquery`, `citations`, `references`, `trending`, and lazy `stream()` async-iterable cursor pagination.
- **`ExportService`** — 9 named formats (BibTeX, RIS, EndNote, AASTeX, MNRAS, Icarus, SoPh, RefAbsXML, RSS) plus custom format templates.
- **`MetricsService`** — all ADS metric types with typed `hIndex`, `gIndex`, `totalCitations` helpers.
- **`LibrariesService`** — full CRUD, document management, permissions, ownership transfer, set operations (union / intersection / difference / copy / empty).
- **`JournalsService`** — summary, journal details, volume, ISSN lookup, holdings, paginated list.
- **`ResolverService`** — 11 link types, `fullTextUrl`, `preprintUrl`.
- **`ObjectsService`** — `resolve`, `query`, `resolveMany` with proper path encoding of special chars (`*`, `!`, etc.).
- **`OracleService`** — `alsoRead`, `matchDocument`.
- **`VisService`** — author network, paper network, word cloud.
- **`AccountsService`** — token validation, rate-limit status.
- **`CitationHelperService`** — missing-reference suggestions.
- **`FeedbackService`** — user feedback submission.
- **`PaginationService`** — `count` (rows=0 probe), `collectAll`, `pages` (async-iterable page stream).
- **Async batch helpers** — `searchAll`, `fetchMetrics`, `exportAll`, `resolveUrls`, `asyncMap` with semaphore-bounded concurrency.
- **`Query` builder** — immutable, composable Solr query builder with `toParams()` and full field/sort/facet/highlight/cursor support.
- **Retry** — full-jitter exponential back-off (AWS style), configurable per-client.
- **Rate-limit tracking** — parses `X-RateLimit-*` headers; fires `onRateLimitWarning` callback when quota first crosses threshold.
- **`AdsError`** structured error type with typed `kind` discriminant, `statusCode`, `retryAfterMs`.
- Dual ESM + CJS builds with full `.d.ts` type declarations.
- Zero runtime dependencies — uses native `fetch` (Node ≥ 18).
- Full ESLint 9 flat-config with `typescript-eslint` strict + stylistic rules.
- GitHub Actions CI (Node 18/20/22, Ubuntu/Windows/macOS) and automated npm release workflow.

[0.1.0]: https://github.com/iamkanishka/adsabs-client-ts/releases/tag/v0.1.0
