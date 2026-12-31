# Contributing

The reusable [decoded image loader](packages/decoded-image-loader/README.md) is open for bug reports, reproducible examples, documentation improvements, and focused fixes. It is an initial source release. The surrounding website is a personal portfolio with separate content and rights boundaries; read [RIGHTS.md](RIGHTS.md) before reusing or contributing material.

## Start here

1. Read the package API and run its interactive example with `npm run demo:loader`.
2. Search existing issues. For a defect, include a minimal reproduction, browser/version, expected behavior, and what actually happened. Mention reduced-motion or data-saving settings when relevant.
3. For an API or design change, open a discussion in an issue before implementing a large change. Small documentation fixes can go directly to a pull request.

Useful contributions include real Safari/WebKit and Firefox compatibility reports, a reproducible responsive-image layout-change case, and measured memory behavior with a stated measurement method. These are areas for investigation, not claims that a specific defect or benchmark has already been established.

Do not post passwords, tokens, account records, or personal information in issues. Report a potential vulnerability through the route described in [SECURITY.md](SECURITY.md).

## Work locally

Use Node.js 24. The package tests and demo server require no installation:

```sh
node --test packages/decoded-image-loader/test/*.test.mjs
npm run demo:loader
```

For the website and TypeScript checks, install the committed root lockfile:

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build
npm run check:site
```

Use a branch and keep a pull request focused on one useful change. Cover changed loading, recovery, or lifecycle behavior with a regression test. Tests that only repeat implementation details are less useful than observable failures and recovery.

Describe the problem, resulting behavior, tests run, and remaining limitations. Browser testing should identify the browser and viewport; do not describe viewport emulation as a physical-device test. Keep download, adoption, accessibility, and performance claims evidence-based.

## Website boundaries

Edit source in `src/` and assets in `public/`, not generated root HTML or `_astro/`. Follow [content requirements](docs/CONTENT.md). Book covers, artwork, photographs, and personal text are not part of the MIT package. Changes to personal details, published books, project outcomes, or academic claims need owner-confirmed facts.

Production uses `main` at the repository root. A pull request does not deploy. Before a reviewed website release, build and verify `dist/`, prepare its generated files with `npm run release:stage`, then verify `npm run check:site -- --release`. See [deployment instructions](docs/DEPLOYMENT.md). Only a reviewed production merge should publish those changes.

There is no promised response time for contributions. Keep feedback respectful, actionable, and relevant to the project.
