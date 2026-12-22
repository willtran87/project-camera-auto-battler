import './ui/style.css';
import { App } from './app/app';

const app = new App();
// Handles for automated checks and for poking around in development.
if (import.meta.env.DEV) Object.assign(window, { autofocus: app });
void app.start();
