// SPDX-License-Identifier: MIT
export interface ImageSource {
  src: string;
  srcset?: string;
  sizes?: string;
  alt?: string;
  width?: number;
  height?: number;
}
export interface LoaderOptions {
  maxConcurrent?: number;
  cacheSize?: number;
  maxQueued?: number;
  timeoutMs?: number;
  createImage?: () => HTMLImageElement;
}
export interface ImageLoader {
  load(source: ImageSource, options?: { priority?: boolean }): Promise<HTMLImageElement>;
  clearCache(): void;
  getStats(): { active: number; queued: number; cached: number; disposed: boolean };
  dispose(): void;
}
export function createImageLoader(options?: LoaderOptions): ImageLoader;
