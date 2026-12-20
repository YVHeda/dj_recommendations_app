// Entry point: loads the styles and starts the app (milestone M3).
import './ui/styles.css';
import { startApp } from './ui/app';

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  startApp(root).catch((e: unknown) => {
    root.textContent = `The app could not start: ${e instanceof Error ? e.message : String(e)}. Reload the page to try again.`;
  });
}
