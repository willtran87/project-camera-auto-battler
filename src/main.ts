import './ui/style.css';
import { App } from './app/app';
import { keepOffline } from './app/offline';

const app = new App();
// Handles for automated checks and for poking around in development.
if (import.meta.env.DEV) Object.assign(window, { autofocus: app });
void app.start().then(() => {
  // Once the game is up, so that it doesn't compete with the models for the connection.
  if (import.meta.env.PROD) app.loading?.then(() => keepOffline(() => app.newVersion())).catch((e) => console.warn(e));
});
