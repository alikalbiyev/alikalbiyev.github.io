import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { pages, portfolioLayout, preloadWorld } from './build/portfolio-layout.js';

export default defineConfig({
  base: './',
  appType: 'mpa',
  input: pages.map(({ directory }) => resolve(import.meta.dirname, directory, 'index.html')),
  plugins: [portfolioLayout(import.meta.dirname), preloadWorld(import.meta.dirname)],
});
