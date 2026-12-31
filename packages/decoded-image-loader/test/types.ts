// SPDX-License-Identifier: MIT
import { createImageLoader, type ImageSource, type ImageLoader } from '../src/index.js';

const source: ImageSource = { src: '/diagram.webp', alt: 'A diagram', width: 800, height: 600 };
const loader: ImageLoader = createImageLoader({ maxConcurrent: 2, cacheSize: 4 });
const pending: Promise<HTMLImageElement> = loader.load(source, { priority: true });
void pending.catch(() => {});
const active: number = loader.getStats().active;
void active;
loader.clearCache();
loader.dispose();
// @ts-expect-error Source is required.
loader.load();
// @ts-expect-error The concurrency limit is numeric.
createImageLoader({ maxConcurrent: '2' });
// @ts-expect-error The image factory must produce an image element.
createImageLoader({ createImage: () => ({}) });
