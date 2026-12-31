// SPDX-License-Identifier: MIT
import { createImageLoader } from '../src/index.js';

function mount() {
  const frame = document.querySelector('#frame');
  const range = document.querySelector('#view');
  const caption = document.querySelector('#caption');
  const status = document.querySelector('#status');
  const stats = document.querySelector('#stats');
  const previous = document.querySelector('#previous');
  const next = document.querySelector('#next');
  const fail = document.querySelector('#fail');
  const loader = createImageLoader({ maxConcurrent: 2, cacheSize: 3 });
  const frames = Array.from({ length: 5 }, (_, index) => {
    if (index === 0) return { src: './poster.svg', alt: 'A circle diagram with its marker at the top, labelled Frame 1.' };
    const angle = index * Math.PI * 2 / 5;
    const x = 400 + Math.sin(angle) * 95;
    const y = 220 - Math.cos(angle) * 95;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="480"><rect width="800" height="480" rx="20" fill="#e8e5dc"/><circle cx="400" cy="220" r="95" fill="none" stroke="#1d3835" stroke-width="3"/><path d="M400 220L${x} ${y}" stroke="#1d3835" stroke-width="3"/><circle cx="${x}" cy="${y}" r="16" fill="#b64425"/><text x="400" y="395" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#1d3835">Frame ${index + 1}</text></svg>`;
    return { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt: `A circle diagram rotated to position ${index + 1} of 5, labelled Frame ${index + 1}.` };
  });
  let active = Number(range.value);
  let generation = 0;
  let disposed = false;
  const aborter = new AbortController();
  const syncStats = () => {
    const value = loader.getStats();
    stats.textContent = `${value.active} active · ${value.queued} queued · ${value.cached} cached`;
  };
  function syncRange(index) {
    range.value = String(index);
    range.setAttribute('aria-valuetext', `Frame ${index + 1} of ${frames.length}`);
  }
  async function show(index, broken = false) {
    const ticket = ++generation;
    if (!broken) syncRange(index);
    frame.setAttribute('aria-busy', 'true');
    status.dataset.error = 'false';
    status.textContent = broken ? 'Trying the unavailable image…' : `Loading frame ${index + 1}…`;
    try {
      const pending = loader.load(broken ? { src: './missing-image.webp' } : frames[index], { priority: true });
      syncStats();
      const image = await pending;
      if (disposed || ticket !== generation) return;
      image.width = 800; image.height = 480;
      frame.replaceChildren(image);
      active = index;
      syncRange(index);
      caption.textContent = `Frame ${index + 1} of ${frames.length}`;
      status.textContent = `Frame ${index + 1} shown.`;
    } catch {
      if (disposed || ticket !== generation) return;
      syncRange(active);
      status.dataset.error = 'true';
      status.textContent = `The image could not load. Frame ${active + 1} remains visible. Select a frame to retry.`;
    } finally {
      if (!disposed) syncStats();
      if (!disposed && ticket === generation) frame.removeAttribute('aria-busy');
    }
  }
  [range, previous, next, fail].forEach((control) => { control.disabled = false; });
  range.addEventListener('input', () => { void show(Number(range.value)); }, { signal: aborter.signal });
  previous.addEventListener('click', () => { void show((Number(range.value) + frames.length - 1) % frames.length); }, { signal: aborter.signal });
  next.addEventListener('click', () => { void show((Number(range.value) + 1) % frames.length); }, { signal: aborter.signal });
  fail.addEventListener('click', () => { void show(active, true); }, { signal: aborter.signal });
  syncStats();
  return () => {
    disposed = true;
    generation++;
    aborter.abort();
    loader.dispose();
    frame.removeAttribute('aria-busy');
  };
}
let dispose = mount();
window.addEventListener('pagehide', () => dispose());
window.addEventListener('pageshow', (event) => { if (event.persisted) dispose = mount(); });
