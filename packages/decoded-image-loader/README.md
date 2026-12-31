# Decoded image loader

A small browser module for image galleries, product views, and image sequences. It resolves a requested image only after loading and decoding succeed, while bounding simultaneous jobs, queued work, and retained images. The portfolio's [propulsion viewer](../../src/scripts/product-study.ts) uses this same module.

**Status:** initial source release, version 0.1.0. Not published to npm. No downstream adoption, download counts, performance benchmark, or cross-browser certification is claimed.

## Try the example

From the repository root, with Node.js 24:

```sh
npm run demo:loader
```

Open the local URL printed by the command. The example uses original SVG diagrams and native buttons and a range input. Select frames rapidly, use the keyboard, and try the unavailable image. A failed replacement keeps the previous image and restores the control. Without JavaScript, the initial poster is still visible. There is no automatic motion or speculative preloading in this example.

The example server has no dependencies, binds only to `127.0.0.1`, and serves only this package. Stop it with Ctrl+C. Browser modules need HTTP; opening the HTML through `file://` is not supported.

## Use in another project

Copy this directory, keeping `LICENSE`, and import `src/index.js` using your project's local path. Alternatively, make a local package archive:

```sh
cd packages/decoded-image-loader
npm pack
```

Install the resulting `.tgz` in the consuming project with `npm install /path/to/archive.tgz`, then import `@salimnajim/decoded-image-loader`. There are no runtime dependencies or required framework. TypeScript declarations are included. This is a local installation example, not an npm registry package name you can install remotely.

```js
import { createImageLoader } from './decoded-image-loader/src/index.js';

const loader = createImageLoader({
  maxConcurrent: 2,
  cacheSize: 6,
  maxQueued: 32,
  timeoutMs: 15000,
});

try {
  const image = await loader.load({
    src: '/images/diagram-1200.webp',
    srcset: '/images/diagram-600.webp 600w, /images/diagram-1200.webp 1200w',
    sizes: '(max-width: 700px) 100vw, 50vw',
    alt: 'Describe what this particular view communicates.',
    width: 1200,
    height: 800,
  }, { priority: true });
  // Commit to the DOM only after success. Keep an existing poster on failure.
  document.querySelector('#frame').replaceChildren(image);
} catch (error) {
  document.querySelector('#status').textContent = 'This view could not load. Try again.';
}

// Call loader.dispose() when this component unmounts.
```

### Avoid stale selections

The loader deliberately does not choose which image to show. Two requests may finish out of order. Keep a generation counter in the rendering component:

```js
let generation = 0;
async function show(source) {
  const ticket = ++generation;
  try {
    const image = await loader.load(source, { priority: true });
    if (ticket !== generation) return;
    frame.replaceChildren(image);
  } catch {
    if (ticket !== generation) return;
    status.textContent = 'This view could not load. The current image remains visible.';
  }
}
function unmount() {
  generation++;
  loader.dispose();
}
```

Handle every rejected promise, including preloads. For several optional preloads, `Promise.allSettled()` is appropriate. Avoid preloading automatically when the user prefers reduced motion or data saving; those preferences belong to your component's policy. Use native controls, meaningful alternative text, a polite status region, and a static poster.

## API

`createImageLoader(options?)` creates an independent loader. Importing it does not access browser globals. The default `Image` constructor is used only when a job starts. A factory `createImage: () => HTMLImageElement` can target another window or support testing.

| Option | Default | Meaning |
| --- | --- | --- |
| `maxConcurrent` | `2` | Maximum active load/decode jobs; positive integer |
| `cacheSize` | `6` | Successful images held in an LRU cache; zero disables caching |
| `maxQueued` | `32` | Waiting jobs, excluding active jobs; zero allows immediate jobs only |
| `timeoutMs` | `15000` | Timeout from job start through decode; positive integer |

`load(source, { priority?: boolean })` returns `Promise<HTMLImageElement>`. `src` is required; `srcset`, `sizes`, `alt`, `width`, and `height` are optional. Sizes and responsive candidates are assigned before `src`. Identical descriptors share pending work and cache entries. Priority promotes a queued job; it does not interrupt active work. A full queue rejects additional distinct jobs so callers can retry deliberately.

Network failures, decode failures, invalid pixel data, and timeouts reject and are not cached. Retrying the same descriptor creates fresh work. Queue waiting time does not count toward a job's timeout. Descriptors are snapshotted, so changing the caller's object does not mutate waiting work.

`clearCache()` releases the loader's references to successful images; it does not cancel active requests or clear the browser's resource cache. `getStats()` reports `{ active, queued, cached, disposed }` for local diagnostics, with no telemetry. `dispose()` is idempotent: it rejects pending work, removes listeners, clears timers and cached references, and prevents further loads. It detaches `srcset` and `src` from active image elements; actual network cancellation and decoded-memory reclamation remain browser-controlled.

## Boundaries

- A cached value is the same mutable `HTMLImageElement`. Do not change its source attributes. Attaching it elsewhere moves that node. For multiple simultaneous viewers, use separate loaders, or clone and decode the clone before display.
- A concurrency slot includes decoding. Bounds apply to loader-owned jobs and references, not total browser network connections or GPU memory.
- Relative image URLs resolve against the consuming document. Cross-origin URLs are subject to the browser and server's normal policies; this module provides no proxy or CORS bypass.
- Responsive source selection is browser-controlled. If layout changes need a new `sizes` policy, pass the updated descriptor. A previously resolved image does not promise all future responsive candidates have decoded.
- There is no fetch cancellation signal, automatic scroll mapping, animation, view-selection state, analytics, or DOM controller in this module.
- The optional decode fallback checks `naturalWidth` after `load` when `decode()` is unavailable. It is weaker than an explicit successful decode.

## Verify

The package's dependency-free behavioral tests run with:

```sh
node --test packages/decoded-image-loader/test/*.test.mjs
```

From an installed repository checkout, `npm run check:loader` also checks the JavaScript implementation and a TypeScript consumer. `npm run check:viewer` verifies the portfolio integration. The behavioral suite covers concurrency through decode, priority, duplicate requests, queue limits, failures, retry, LRU eviction, timeout recovery, disposal, invalid input, and caller mutation. These tests use controlled image doubles. Browser checks and their limits are recorded in [the implementation notes](../../docs/IMAGE-LOADER.md).

## License

All original code, tests, examples, and documentation inside this package directory are licensed under [MIT](LICENSE). This license does not extend to the rest of the repository, book covers, personal content, fonts, or other artwork. See the root [rights overview](../../RIGHTS.md).
