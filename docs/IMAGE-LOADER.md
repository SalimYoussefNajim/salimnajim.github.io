# Reusable image loader and portfolio integration

## Result

The propulsion viewer now uses `packages/decoded-image-loader/src/index.js` rather than keeping a second private implementation of image downloading and decoding. The module is an independently usable browser package with no runtime dependencies, MIT licensing scoped to its directory, TypeScript declarations, and an original SVG example.

The viewer still owns view selection, stale-response rejection, native controls, labels, scroll policy, progressive enhancement, and the last valid image. The new loader owns concurrent jobs, responsive-source setup, successful-image caching, queue priority, timeout, retry, and disposal. The initial HTML poster does not depend on JavaScript.

A concrete recovery improvement is a 15-second timeout covering both network loading and decoding. Previously a request or decode that never settled could leave a selected view busy indefinitely. The viewer can now report failure, keep the existing image, clear the busy state, and retry. Disposing the viewer also rejects its pending image jobs and detaches their source attributes.

## Validation on 1 January 2027

Local environment: Windows, Node.js 24.13.0, npm 11.6.2. Installed from the existing lockfile with `npm ci`; no dependency versions or lockfile entries changed. Astro telemetry was disabled for local validation to avoid writing user-level configuration outside the checkout.

- `npm run check:loader`: 19 behavioral tests pass, plus strict checking of the JavaScript implementation and a TypeScript consumer. Tests use controlled image doubles and a deterministic timer for timeout recovery.
- `npm run check:viewer`: 64 propulsion-viewer checks and 63 kinetic-viewer checks pass. The additional propulsion regression exercises an indefinitely pending decode, preserved poster, cleared busy state, and a successful retry.
- `npm run typecheck`: no errors, warnings, or hints in 27 Astro/source files.
- `npm run lint`: passes for the website, new loader source and declarations, and example script.
- `npm run build` and `npm run check:site`: pass for 13 HTML pages and 437 internal references. Existing source/content and local-media checks pass.
- `npm pack --dry-run`: package contains only its implementation, declarations, README, license, and manifest. A real local archive is also tested in a separate consumer before publication.

Browser checks used the installed Chrome at a 1280 × 609 CSS-pixel viewport. In the standalone example, Next displayed a decoded frame, the deliberately missing image kept the previous frame with a recoverable status, and keyboard End displayed frame 5 with matching range value, caption, and alternative text. The displayed image had nonzero pixel dimensions and the page had no horizontal overflow. The loader state showed no active or queued work after completion. The missing-image example intentionally produces a failed resource request.

In the production preview of `/aerospace/`, Exploded selection and keyboard End/Cutaway produced the expected active view, decoded image, and pressed state. No browser errors or warnings were recorded on that page, and it had no horizontal overflow at that viewport.

This validation does not establish physical-phone behavior, Safari/WebKit or Firefox compatibility, comprehensive accessibility conformance, memory usage, laboratory performance scores, or field performance. The package bounds its own job count and references; the browser controls network cancellation and resource reclamation. The example and unit tests are not evidence of external adoption.

## Contribution and release

Use [CONTRIBUTING.md](../CONTRIBUTING.md), the package's [API guide](../packages/decoded-image-loader/README.md), and [RIGHTS.md](../RIGHTS.md). The repository's CI now checks this module on pull requests and the maintained development and main branches. The release staging script protects `packages/` and the new root contributor/rights documents from generated-file overwrites.

The package is version 0.1.0 and is not published to the npm registry. A local `.tgz` can be built with `npm pack` from its directory. The example runs locally with `npm run demo:loader`. Website publication retains the existing GitHub Pages `main`/root destination and deployment instructions.
