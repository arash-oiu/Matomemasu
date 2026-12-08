import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA Service Worker with automatic update checks on focus & periodic polling.
// Reload safely when a new service worker takes control, deferring reload if the user
// is actively typing in a form or has a dialog/modal open so unsaved input is never lost.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let reloading = false;
  let pendingReload = false;

  const isUserEditingOrModalOpen = (): boolean => {
    const active = document.activeElement;
    if (active) {
      const tag = active.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (active as HTMLElement).isContentEditable
      ) {
        return true;
      }
    }
    return Boolean(document.querySelector('[role="dialog"]'));
  };

  const triggerSafeReload = () => {
    if (reloading) return;
    if (isUserEditingOrModalOpen()) {
      pendingReload = true;
      return;
    }
    reloading = true;
    window.location.reload();
  };

  const tryDeferredReload = () => {
    if (!pendingReload || reloading) return;
    window.setTimeout(() => {
      if (pendingReload && !reloading && !isUserEditingOrModalOpen()) {
        reloading = true;
        window.location.reload();
      }
    }, 800);
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    triggerSafeReload();
  });

  document.addEventListener('focusout', tryDeferredReload);
  document.addEventListener('click', tryDeferredReload);

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkUpdate = () => {
        if (navigator.onLine && !isUserEditingOrModalOpen()) {
          void registration.update().catch(() => {});
        }
      };

      // Check immediately and whenever the installed PWA returns to foreground
      checkUpdate();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          if (pendingReload && !isUserEditingOrModalOpen()) {
            triggerSafeReload();
            return;
          }
          checkUpdate();
        }
      });
      window.addEventListener('focus', checkUpdate);
      window.setInterval(checkUpdate, 5 * 60 * 1000);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
