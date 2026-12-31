// SPDX-License-Identifier: MIT
/**
 * @typedef {object} ImageSource
 * @property {string} src Fallback image URL. Relative URLs resolve against the page.
 * @property {string} [srcset] Responsive image candidates.
 * @property {string} [sizes] Layout size, set before srcset and src.
 * @property {string} [alt] Alternative text for the returned image.
 * @property {number} [width] Intrinsic width.
 * @property {number} [height] Intrinsic height.
 */
/**
 * @typedef {object} LoaderOptions
 * @property {number} [maxConcurrent=2] Maximum simultaneous load/decode jobs.
 * @property {number} [cacheSize=6] Maximum retained successful images; zero disables caching.
 * @property {number} [maxQueued=32] Maximum waiting jobs, excluding active jobs.
 * @property {number} [timeoutMs=15000] Time limit for each active load including decode.
 * @property {() => HTMLImageElement} [createImage] Optional image factory for tests or another window.
 */
/**
 * @typedef {object} Job
 * @property {string} key
 * @property {ImageSource} source
 * @property {Promise<HTMLImageElement>} promise
 * @property {(image: HTMLImageElement) => void} resolve
 * @property {(reason: Error) => void} reject
 * @property {boolean} started
 * @property {((reason: Error) => void) | undefined} cancel
 */

/**
 * Create an independent decoded-image loader. Importing the module is safe on
 * servers; the default Image constructor is only used when a load starts.
 * Callers retain control of rendering, stale selections, and accessibility.
 * @param {LoaderOptions} [options]
 */
export function createImageLoader(options = {}) {
  const { maxConcurrent = 2, cacheSize = 6, maxQueued = 32, timeoutMs = 15000,
    createImage = () => new Image() } = options;
  for (const [name, value, minimum] of /** @type {[string, number, number][]} */ ([
    ['maxConcurrent', maxConcurrent, 1], ['cacheSize', cacheSize, 0],
    ['maxQueued', maxQueued, 0], ['timeoutMs', timeoutMs, 1],
  ])) {
    if (!Number.isSafeInteger(value) || value < minimum || value > 2147483647) {
      throw new RangeError(`${name} must be an integer between ${minimum} and 2147483647.`);
    }
  }
  if (typeof createImage !== 'function') throw new TypeError('createImage must be a function.');
  /** @type {Map<string, HTMLImageElement>} */
  const cache = new Map();
  /** @type {Map<string, Job>} */
  const jobs = new Map();
  /** @type {Job[]} */
  const queue = [];
  let active = 0;
  let disposed = false;

  /** @param {Job} job */
  function start(job) {
    job.started = true;
    active++;
    /** @type {HTMLImageElement | undefined} */
    let image;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    let finished = false;
    let decoding = false;
    /** @param {Error | undefined} error */
    function finish(error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      image?.removeEventListener('load', onLoad);
      image?.removeEventListener('error', onError);
      jobs.delete(job.key);
      active--;
      if (error || !image) {
        // Detach responsive candidates too, so dispose/timeout does not leave
        // a srcset request attached. The browser controls actual network abort.
        image?.removeAttribute('srcset');
        image?.removeAttribute('src');
        job.reject(error || new Error('Image factory did not return an image.'));
      } else {
        if (cacheSize > 0) {
          cache.set(job.key, image);
          while (cache.size > cacheSize) {
            const oldest = cache.keys().next().value;
            if (oldest === undefined) break;
            cache.delete(oldest);
          }
        }
        job.resolve(image);
      }
      pump();
    }
    function onError() { finish(new Error(`Image could not load: ${job.source.src}`)); }
    function onLoad() {
      if (finished || decoding || !image) return;
      decoding = true;
      try {
        const decoded = typeof image.decode === 'function' ? image.decode() : Promise.resolve();
        void decoded.then(() => {
          finish(image && image.naturalWidth > 0 ? undefined : new Error('Image has no decoded pixels.'));
        }, () => finish(new Error(`Image could not decode: ${job.source.src}`)));
      } catch { finish(new Error(`Image could not decode: ${job.source.src}`)); }
    }
    job.cancel = finish;
    try {
      image = createImage();
      image.decoding = 'async';
      image.alt = job.source.alt || '';
      if (job.source.width !== undefined) image.width = job.source.width;
      if (job.source.height !== undefined) image.height = job.source.height;
      image.addEventListener('load', onLoad);
      image.addEventListener('error', onError);
      timer = setTimeout(() => finish(new Error(`Image timed out: ${job.source.src}`)), timeoutMs);
      if (job.source.sizes) image.sizes = job.source.sizes;
      if (job.source.srcset) image.srcset = job.source.srcset;
      image.src = job.source.src;
      // A supplied factory may return an already-loaded image without an event.
      if (image.complete) {
        if (image.naturalWidth > 0) onLoad();
        else onError();
      }
    } catch (error) { finish(error instanceof Error ? error : new Error('Image setup failed.')); }
  }
  function pump() {
    if (disposed) return;
    while (active < maxConcurrent && queue.length > 0) {
      const job = queue.shift();
      if (job) start(job);
    }
  }
  /**
   * Identical descriptors share a pending promise and a cached image. A priority
   * request moves waiting work ahead of preloads, without cancelling active work.
   * @param {ImageSource} source
   * @param {{ priority?: boolean }} [loadOptions]
   * @returns {Promise<HTMLImageElement>}
   */
  function load(source, { priority = false } = {}) {
    if (disposed) return Promise.reject(new Error('Image loader has been disposed.'));
    if (!source || typeof source.src !== 'string' || !source.src.trim()) {
      return Promise.reject(new TypeError('source.src must be a non-empty URL string.'));
    }
    for (const name of /** @type {const} */ (['srcset', 'sizes', 'alt'])) {
      if (source[name] !== undefined && typeof source[name] !== 'string') {
        return Promise.reject(new TypeError(`source.${name} must be a string.`));
      }
    }
    for (const name of /** @type {const} */ (['width', 'height'])) {
      if (source[name] !== undefined && (!Number.isSafeInteger(source[name]) || source[name] <= 0)) {
        return Promise.reject(new RangeError(`source.${name} must be a positive integer.`));
      }
    }
    const snapshot = { src: source.src, srcset: source.srcset, sizes: source.sizes,
      alt: source.alt, width: source.width, height: source.height };
    const key = JSON.stringify(snapshot);
    const ready = cache.get(key);
    if (ready) {
      cache.delete(key);
      cache.set(key, ready);
      return Promise.resolve(ready);
    }
    const existing = jobs.get(key);
    if (existing) {
      if (priority && !existing.started) {
        queue.splice(queue.indexOf(existing), 1);
        queue.unshift(existing);
      }
      return existing.promise;
    }
    if (active >= maxConcurrent && queue.length >= maxQueued) {
      return Promise.reject(new Error('Image loader queue is full.'));
    }
    /** @type {(image: HTMLImageElement) => void} */
    let resolve = () => {};
    /** @type {(reason: Error) => void} */
    let reject = () => {};
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    const job = { key, source: snapshot, promise, resolve, reject, started: false, cancel: undefined };
    jobs.set(key, job);
    if (priority) queue.unshift(job);
    else queue.push(job);
    pump();
    return promise;
  }
  return {
    load,
    clearCache() { cache.clear(); },
    getStats() { return { active, queued: queue.length, cached: cache.size, disposed }; },
    dispose() {
      if (disposed) return;
      disposed = true;
      const error = new Error('Image loader has been disposed.');
      for (const job of queue.splice(0)) { jobs.delete(job.key); job.reject(error); }
      for (const job of [...jobs.values()]) job.cancel?.(error);
      cache.clear();
    },
  };
}
