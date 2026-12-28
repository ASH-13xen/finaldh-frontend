import { useEffect, useState } from 'react';

// While a student is answering questions, the side menu and the phone tab bar step aside (exam focus,
// and no bottom bar covering the answer buttons). The runner turns it on; leaving turns it off.
let current = false;
const EVENT = 'focus-mode';

export function setFocusMode(on) {
  current = !!on;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: current }));
}

export function useFocusMode() {
  const [on, setOn] = useState(current);
  useEffect(() => {
    const handler = (e) => setOn(!!e.detail);
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, []);
  return on;
}
