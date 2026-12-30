import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { inject as injectVercelAnalytics } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

bootstrapApplication(App, appConfig)
  .catch(() => {})
  .then(() => {
    injectVercelAnalytics();
    injectSpeedInsights();

    if ('serviceWorker' in navigator) {
      if (isDevMode()) {
        navigator.serviceWorker
          .getRegistrations()
          .then((registrations) =>
            registrations.forEach((registration) => registration.unregister()),
          );

        caches.keys().then((keys) => keys.forEach((key) => caches.delete(key)));

        return;
      }
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }
  });
