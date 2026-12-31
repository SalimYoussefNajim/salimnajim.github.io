// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createImageLoader } from '../src/index.js';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
function fixture(options = {}) {
  const images = [];
  class FakeImage extends EventTarget {
    complete = false;
    naturalWidth = 0;
    attributes = new Map();
    assigned = [];
    decoded = deferred();
    constructor() { super(); images.push(this); }
    set src(value) { this.attributes.set('src', value); this.assigned.push('src'); }
    get src() { return this.attributes.get('src'); }
    set srcset(value) { this.attributes.set('srcset', value); this.assigned.push('srcset'); }
    get srcset() { return this.attributes.get('srcset'); }
    set sizes(value) { this.attributes.set('sizes', value); this.assigned.push('sizes'); }
    get sizes() { return this.attributes.get('sizes'); }
    removeAttribute(name) { this.attributes.delete(name); }
    decode() { return this.decoded.promise; }
    load(width = 80) { this.complete = true; this.naturalWidth = width; this.dispatchEvent(new Event('load')); }
    fail() { this.complete = true; this.dispatchEvent(new Event('error')); }
  }
  const loader = createImageLoader({ createImage: () => new FakeImage(), ...options });
  const finish = async (image) => { image.load(); image.decoded.resolve(); await Promise.resolve(); };
  return { loader, images, finish };
}

test('resolves only after decode; assigns responsive attributes before src', async () => {
  const f = fixture();
  const promise = f.loader.load({ src: 'a.webp', srcset: 'a-small.webp 400w, a.webp 800w', sizes: '50vw', alt: 'A diagram', width: 800, height: 600 });
  const image = f.images[0];
  assert.deepEqual(image.assigned, ['sizes', 'srcset', 'src']);
  assert.equal(image.alt, 'A diagram');
  assert.equal(image.width, 800);
  assert.equal(image.height, 600);
  let resolved = false;
  void promise.then(() => { resolved = true; });
  image.load();
  await Promise.resolve();
  assert.equal(resolved, false);
  image.decoded.resolve();
  assert.equal(await promise, image);
  f.loader.dispose();
});

test('deduplicates pending descriptors and returns cached decoded images', async () => {
  const f = fixture();
  const a = f.loader.load({ src: 'a.webp' });
  assert.equal(f.loader.load({ src: 'a.webp' }), a);
  assert.equal(f.images.length, 1);
  await f.finish(f.images[0]);
  assert.equal(await f.loader.load({ src: 'a.webp' }), await a);
  assert.deepEqual(f.loader.getStats(), { active: 0, queued: 0, cached: 1, disposed: false });
  f.loader.dispose();
});

test('responsive descriptors and alternative text do not incorrectly share images', async () => {
  const f = fixture({ maxConcurrent: 3 });
  const jobs = [
    f.loader.load({ src: 'a.webp', sizes: '50vw', alt: 'First' }),
    f.loader.load({ src: 'a.webp', sizes: '100vw', alt: 'First' }),
    f.loader.load({ src: 'a.webp', sizes: '50vw', alt: 'Second' }),
  ];
  assert.equal(f.images.length, 3);
  await Promise.all(f.images.map(f.finish));
  assert.equal(new Set(await Promise.all(jobs)).size, 3);
  f.loader.dispose();
});

test('bounds simultaneous decodes and promotes an already-queued user selection', async () => {
  const f = fixture({ maxConcurrent: 1 });
  const a = f.loader.load({ src: 'a.webp' });
  const b = f.loader.load({ src: 'b.webp' });
  const c = f.loader.load({ src: 'c.webp' });
  assert.equal(f.loader.load({ src: 'c.webp' }, { priority: true }), c);
  assert.equal(f.images.length, 1);
  f.images[0].load();
  await Promise.resolve();
  assert.equal(f.images.length, 1, 'decode occupies its concurrency slot');
  f.images[0].decoded.resolve(); await a;
  assert.equal(f.images[1].src, 'c.webp');
  await f.finish(f.images[1]); await c;
  assert.equal(f.images[2].src, 'b.webp');
  await f.finish(f.images[2]); await b;
  f.loader.dispose();
});

test('new priority jobs also move ahead of waiting background work', async () => {
  const f = fixture({ maxConcurrent: 1 });
  const jobs = [f.loader.load({ src: 'active' }), f.loader.load({ src: 'background' }), f.loader.load({ src: 'selected' }, { priority: true })];
  await f.finish(f.images[0]); await jobs[0];
  assert.equal(f.images[1].src, 'selected');
  await f.finish(f.images[1]); await jobs[2];
  await f.finish(f.images[2]); await jobs[1];
  f.loader.dispose();
});

test('failed network loads are retryable and release a waiting job', async () => {
  const f = fixture({ maxConcurrent: 1 });
  const a = assert.rejects(f.loader.load({ src: 'broken' }), /could not load/);
  const b = f.loader.load({ src: 'next' });
  f.images[0].fail(); await a;
  assert.equal(f.images[0].src, undefined);
  assert.equal(f.images[1].src, 'next');
  await f.finish(f.images[1]); await b;
  const retry = f.loader.load({ src: 'broken' });
  await f.finish(f.images[2]); await retry;
  f.loader.dispose();
});

test('decode rejection and images without pixels never enter the cache', async () => {
  const f = fixture();
  const a = assert.rejects(f.loader.load({ src: 'bad-encoding' }), /could not decode/);
  f.images[0].load(); f.images[0].decoded.reject(new Error('bad bytes')); await a;
  const b = assert.rejects(f.loader.load({ src: 'empty' }), /no decoded pixels/);
  f.images[1].load(0); f.images[1].decoded.resolve(); await b;
  assert.equal(f.loader.getStats().cached, 0);
  f.loader.dispose();
});

test('a throwing decoder is treated as a recoverable failure', async () => {
  const f = fixture();
  const result = assert.rejects(f.loader.load({ src: 'bad' }), /could not decode/);
  f.images[0].decode = () => { throw new Error('decode threw'); };
  f.images[0].load(); await result;
  assert.equal(f.loader.getStats().active, 0);
  f.loader.dispose();
});

test('uses load-event pixel checks when decode is unavailable', async () => {
  const f = fixture();
  const promise = f.loader.load({ src: 'fallback' });
  f.images[0].decode = undefined;
  f.images[0].load();
  assert.equal(await promise, f.images[0]);
  f.loader.dispose();
});

test('the least recently used successful image is evicted', async () => {
  const f = fixture({ cacheSize: 2 });
  for (const src of ['a', 'b']) { const job = f.loader.load({ src }); await f.finish(f.images.at(-1)); await job; }
  await f.loader.load({ src: 'a' });
  const c = f.loader.load({ src: 'c' }); await f.finish(f.images.at(-1)); await c;
  await f.loader.load({ src: 'a' });
  assert.equal(f.images.length, 3);
  const b = f.loader.load({ src: 'b' });
  assert.equal(f.images.length, 4);
  await f.finish(f.images.at(-1)); await b;
  assert.equal(f.loader.getStats().cached, 2);
  f.loader.clearCache();
  assert.equal(f.loader.getStats().cached, 0);
  f.loader.dispose();
});

test('cacheSize zero still deduplicates in-flight requests', async () => {
  const f = fixture({ cacheSize: 0 });
  const a = f.loader.load({ src: 'a' }); assert.equal(f.loader.load({ src: 'a' }), a);
  await f.finish(f.images[0]); await a;
  assert.equal(f.loader.getStats().cached, 0);
  const again = f.loader.load({ src: 'a' });
  assert.equal(f.images.length, 2);
  await f.finish(f.images[1]); await again;
  f.loader.dispose();
});

test('queue capacity rejects excess work but permits deduplication', async () => {
  const f = fixture({ maxConcurrent: 1, maxQueued: 1 });
  const a = f.loader.load({ src: 'a' });
  const b = f.loader.load({ src: 'b' });
  assert.equal(f.loader.load({ src: 'b' }), b);
  await assert.rejects(f.loader.load({ src: 'c' }), /queue is full/);
  await f.finish(f.images[0]); await a;
  await f.finish(f.images[1]); await b;
  f.loader.dispose();
});

test('zero queued capacity allows an immediate request only', async () => {
  const f = fixture({ maxConcurrent: 1, maxQueued: 0 });
  const a = f.loader.load({ src: 'a' });
  await assert.rejects(f.loader.load({ src: 'b' }), /queue is full/);
  await f.finish(f.images[0]); await a;
  f.loader.dispose();
});

test('timeouts include decode and allow retry without waiting for a hung decoder', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture({ timeoutMs: 100, maxConcurrent: 1 });
  const timedOut = assert.rejects(f.loader.load({ src: 'slow', srcset: 'slow 1x' }), /timed out/);
  const next = f.loader.load({ src: 'next' });
  f.images[0].load();
  t.mock.timers.tick(100); await timedOut;
  assert.equal(f.images[0].src, undefined);
  assert.equal(f.images[0].srcset, undefined);
  assert.equal(f.images[1].src, 'next');
  f.images[0].decoded.resolve(); await Promise.resolve();
  assert.equal(f.loader.getStats().cached, 0, 'late completion cannot revive timed-out work');
  await f.finish(f.images[1]); await next;
  const retry = f.loader.load({ src: 'slow', srcset: 'slow 1x' });
  await f.finish(f.images[2]); await retry;
  f.loader.dispose();
});

test('disposal rejects active and queued requests and ignores late events', async () => {
  const f = fixture({ maxConcurrent: 1 });
  const a = assert.rejects(f.loader.load({ src: 'a', srcset: 'a 1x' }), /disposed/);
  const b = assert.rejects(f.loader.load({ src: 'b' }), /disposed/);
  f.images[0].load();
  f.loader.dispose(); f.loader.dispose();
  await Promise.all([a, b]);
  f.images[0].decoded.resolve(); await Promise.resolve();
  assert.deepEqual(f.loader.getStats(), { active: 0, queued: 0, cached: 0, disposed: true });
  assert.equal(f.images.length, 1);
  assert.equal(f.images[0].srcset, undefined);
  await assert.rejects(f.loader.load({ src: 'after' }), /disposed/);
});

test('configuration errors fail before any browser work', () => {
  for (const options of [{ maxConcurrent: 0 }, { cacheSize: -1 }, { maxQueued: 0.5 }, { timeoutMs: 0 }, { timeoutMs: Infinity }, { timeoutMs: 2147483648 }, { createImage: null }]) {
    assert.throws(() => createImageLoader(options));
  }
});

test('invalid descriptors reject without starting work', async () => {
  const f = fixture();
  for (const source of [null, {}, { src: '' }, { src: ' ' }, { src: 42 }, { src: 'a', width: -1 }, { src: 'a', height: 0 }, { src: 'a', srcset: 3 }, { src: 'a', alt: {} }]) {
    await assert.rejects(f.loader.load(source));
  }
  assert.equal(f.images.length, 0);
  f.loader.dispose();
});

test('a throwing image factory does not leak a slot or a pending promise', async () => {
  let calls = 0;
  const f = fixture({ createImage: () => { calls++; throw new Error('No image environment'); } });
  await assert.rejects(f.loader.load({ src: 'a' }), /No image environment/);
  await assert.rejects(f.loader.load({ src: 'b' }), /No image environment/);
  assert.equal(calls, 2);
  assert.equal(f.loader.getStats().active, 0);
  f.loader.dispose();
});

test('snapshotting a queued descriptor prevents caller mutation changing the request', async () => {
  const f = fixture({ maxConcurrent: 1 });
  const first = f.loader.load({ src: 'first' });
  const source = { src: 'original', alt: 'Original' };
  const second = f.loader.load(source);
  source.src = 'changed'; source.alt = 'Changed';
  await f.finish(f.images[0]); await first;
  assert.equal(f.images[1].src, 'original');
  assert.equal(f.images[1].alt, 'Original');
  await f.finish(f.images[1]); await second;
  f.loader.dispose();
});
