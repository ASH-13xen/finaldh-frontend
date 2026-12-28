// Google's "Sign in with Google" button (Google Identity Services, loaded by a script tag in index.html).
// That script arrives on its own time - late on a slow phone connection, never if a content blocker stops it -
// so the login page waits for it, sets it up once, then draws the button, and says so when it can't.
const GSI_SRC = 'https://accounts.google.com/gsi/client';

export const gsiReady = () => typeof window !== 'undefined' && !!window.google?.accounts?.id;

const addScript = () => {
  const s = document.createElement('script');
  s.src = GSI_SRC;
  s.async = true;
  s.onerror = () => { window.__gsiFailed = true; };
  document.head.appendChild(s);
};

// Resolves once Google's library is there. If the script failed to load (index.html's tag sets
// window.__gsiFailed), it is tried once more before giving up.
export function loadGsi(timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    let retried = false;
    const tick = () => {
      if (gsiReady()) { resolve(); return; }
      if (window.__gsiFailed && !retried) {
        retried = true;
        window.__gsiFailed = false;
        addScript();
      } else if (window.__gsiFailed || Date.now() - started > timeoutMs) {
        reject(new Error('Google sign-in did not load'));
        return;
      }
      setTimeout(tick, 100);
    };
    tick();
  });
}

// Google's library is set up once per page; the callback goes through `current` so a login page drawn again
// (after a failed sign-in, say) still reaches the latest handler.
let initializedFor = null;
let current = null;

function ensureInitialized(clientId, onCredential) {
  current = onCredential;
  if (initializedFor !== clientId) {
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => current?.(response),
      // One Tap: the browser's own account chooser (FedCM) where supported, Safari's flow otherwise.
      use_fedcm_for_prompt: true,
      itp_support: true,
      cancel_on_tap_outside: false,
      context: 'signin'
    });
    initializedFor = clientId;
  }
}

// Draws the button into `el` (setting the library up first if needed).
export function renderGoogleButton(el, clientId, onCredential) {
  ensureInitialized(clientId, onCredential);
  el.replaceChildren();
  // Google takes a width in pixels (200-400), not a percentage.
  const width = Math.max(200, Math.min(400, Math.floor(el.clientWidth || 300)));
  window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', width, shape: 'rectangular', text: 'signin_with' });
}

// "Continue as <name>" from Google One Tap, so a returning student signs in with one tap. Normal browsers only:
// in-app browsers block Google sign-in altogether. Quietly does nothing when Google decides not to show it.
export function promptOneTap(clientId, onCredential) {
  if (!gsiReady()) return () => {};
  ensureInitialized(clientId, onCredential);
  try { window.google.accounts.id.prompt(); } catch { /* the button is still there */ }
  return () => { try { window.google.accounts.id.cancel(); } catch { /* already closed */ } };
}
