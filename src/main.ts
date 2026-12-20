// Entry point: loads the styles and starts the app (milestone M3).
import './ui/styles.css';
import { startApp } from './ui/app';

const root = document.querySelector<HTMLElement>('#app');
// Offline support (M4): only in the built app, so development always shows fresh code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Without a service worker the app still works online.
    });
  });
}

if (root) {
  startApp(root).catch((e: unknown) => {
    root.textContent = `The app could not start: ${e instanceof Error ? e.message : String(e)}. Reload the page to try again.`;
  });
}
