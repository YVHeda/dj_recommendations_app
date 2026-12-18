import { defineConfig } from 'vite';

// GitHub Pages serves the app from /<repo-name>/, so assets need that base path.
export default defineConfig({
  base: '/dj_recommendations_app/',
});
