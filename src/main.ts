import { bootstrapApplication } from '@angular/platform-browser';
import { environment } from './environments/environment';
import { App } from './app/app';
import { appConfig } from './app/app.config';

bootstrapApplication(App, appConfig).catch(e => console.error(e));
// Keeps the app on the device for bad internet, and receives push messages.
if (!environment.preview && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
