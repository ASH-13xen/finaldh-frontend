import { useEffect, useRef, useState } from 'react';
import { gsap, SplitText, prefersReducedMotion } from '../lib/gsapSetup';
import { detectInAppBrowser, externalBrowserLink, isIOS, isMobileDevice } from '../lib/inAppBrowser';
import { loadGsi, renderGoogleButton, promptOneTap } from '../lib/googleSignIn';

// Clipboard API first; app WebViews often refuse it, so fall back to the old select-and-copy trick
const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      el.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      el.remove();
      return ok;
    } catch {
      return false;
    }
  }
};

export default function LoginSection({ error, googleClientId, onGoogleCredential }) {
  const headlineRef = useRef(null);
  const cardRef = useRef(null);
  const googleButtonRef = useRef(null);
  // The Google button: 'loading' until it is drawn, 'failed' when Google's script never arrived (a blocker,
  // a dropped connection) or the server didn't send the sign-in settings.
  const [button, setButton] = useState('loading');
  // navigator.userAgent is static for the component's lifetime - a plain const is enough,
  // no need for useState/useEffect just to read it once.
  const inAppBrowser = detectInAppBrowser();
  const onMobile = isMobileDevice();
  const ios = isIOS(navigator.userAgent);
  const browserName = ios ? 'Safari' : onMobile ? 'Chrome' : 'your browser';
  const appName = inAppBrowser.label ? `${inAppBrowser.label}'s` : "this app's";
  const openLink = externalBrowserLink();
  const pageUrl = window.location.href;
  const [copied, setCopied] = useState(null); // null | 'ok' | 'failed'
  const [helpOpen, setHelpOpen] = useState(false);

  const handleCopyLink = async () => {
    setCopied((await copyText(pageUrl)) ? 'ok' : 'failed');
    setTimeout(() => setCopied(null), 4000);
  };

  // Draw the Google button whenever this page is on screen.
  useEffect(() => {
    if (!googleClientId) return undefined;
    let cancelled = false;
    let check;
    let stopOneTap = () => {};
    loadGsi()
      .then(() => {
        if (cancelled || !googleButtonRef.current) return;
        renderGoogleButton(googleButtonRef.current, googleClientId, onGoogleCredential);
        setButton('ready');
        // Returning students get Google's "Continue as …" prompt: one tap, no button hunting.
        if (!inAppBrowser.detected) stopOneTap = promptOneTap(googleClientId, onGoogleCredential);
        // Google draws into the box; if nothing shows up, say so rather than leave a blank card.
        check = setTimeout(() => {
          if (!cancelled && !googleButtonRef.current?.childElementCount) setButton('failed');
        }, 3000);
      })
      .catch((err) => {
        console.error('Google sign-in button:', err);
        if (!cancelled) setButton('failed');
      });
    return () => { cancelled = true; clearTimeout(check); stopOneTap(); };
    // inAppBrowser comes from the user agent, which never changes while the page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleClientId, onGoogleCredential]);
  const buttonFailed = !googleClientId || button === 'failed';

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const tl = gsap.timeline();
    let split;
    if (headlineRef.current) {
      split = new SplitText(headlineRef.current, { type: 'words' });
      gsap.set(split.words, { opacity: 0, y: 14 });
      tl.to(split.words, { opacity: 1, y: 0, duration: 0.5, stagger: 0.04, ease: 'power2.out' });
    }
    if (cardRef.current) {
      // fromTo (not from) — React StrictMode's dev-only double-invoke runs this effect
      // twice; gsap.from() would capture the card's already-zeroed current opacity (left
      // by the first, unkilled timeline) as its end-state, animating 0 -> 0 visibly static.
      tl.fromTo(cardRef.current, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '-=0.15');
    }
    return () => {
      split?.revert();
      tl.kill();
    };
  }, []);

  return (
    <div className="min-h-screen bg-page text-text-primary flex flex-col lg:flex-row">
      {/* Left: editorial brand moment */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 lg:px-20 py-16 lg:py-0 relative overflow-hidden">
        <span aria-hidden="true" className="hidden lg:block font-display absolute -top-10 -left-4 text-[14rem] leading-none text-brand/6 select-none pointer-events-none">&ldquo;</span>
        <div className="max-w-lg relative">
          <span className="text-[11px] font-sans font-bold uppercase tracking-widest text-brand block mb-4">The Dark Horse UPSC</span>
          <h1 ref={headlineRef} className="font-display font-semibold text-4xl sm:text-5xl lg:text-6xl leading-[1.05] tracking-tight text-text-primary">
            Prepare with precision.
          </h1>
          <p className="mt-6 text-sm sm:text-base text-text-secondary font-medium max-w-md leading-relaxed">
            Topic-wise study guides, previous-year questions, progress tracking and Abhivyakti, our interview prep — built around one goal: clearing the UPSC Civil Services Examination.
          </p>
        </div>
      </div>

      {/* Right: sign-in card */}
      <div className="flex-1 flex items-center justify-center px-4 py-10 lg:py-0 bg-surface-raised lg:border-l border-border-default">
        <div ref={cardRef} className="w-full max-w-md bg-surface border border-border-default rounded-2xl p-8 shadow-xl flex flex-col">
          <div className="flex items-center justify-center w-12 h-12 bg-accent-soft-bg border border-accent-soft-border text-brand rounded-xl mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
          </div>

          <h2 className="font-display font-semibold text-2xl text-text-primary leading-snug">Sign in</h2>
          <p className="text-sm text-text-secondary mt-2 font-medium">Use your Google account. You stay signed in on this device for 7 days.</p>

          {error && (
            <div className="mt-5 p-3.5 bg-status-danger-bg border border-status-danger-text/30 text-status-danger-text text-xs font-medium rounded-xl flex items-start gap-2.5">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4 mt-0.5 shrink-0"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span>{error}</span>
            </div>
          )}

          {inAppBrowser.detected && (
            <div className="mt-6 flex flex-col gap-3">
              {openLink ? (
                <a
                  href={openLink}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-brand hover:bg-brand-hover text-text-on-accent rounded-xl text-sm font-sans font-bold transition-all duration-200"
                >
                  Continue in {browserName}
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>
              ) : (
                <button type="button" onClick={handleCopyLink} className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-brand hover:bg-brand-hover text-text-on-accent rounded-xl text-sm font-sans font-bold transition-all duration-200 cursor-pointer">
                  {copied === 'ok' ? `Link copied: paste it in ${browserName}` : `Copy link to open in ${browserName}`}
                </button>
              )}
              <p className="text-xs text-text-tertiary text-center leading-relaxed font-medium">
                Google sign-in opens in {browserName}, not inside {appName === "this app's" ? 'this app' : appName.replace(/'s$/, '')}.
                {' '}If nothing happens, tap {ios ? <b className="text-text-secondary">•••</b> : <b className="text-text-secondary">⋮</b>} and choose <b className="text-text-secondary">{ios ? 'Open in Safari' : 'Open in browser'}</b>
                {openLink && <>, or <button type="button" onClick={handleCopyLink} className="font-bold text-brand underline underline-offset-2 cursor-pointer">{copied === 'ok' ? 'link copied' : 'copy the link'}</button></>}.
              </p>
              {copied === 'failed' && (
                <p className="text-xs text-text-secondary text-center font-medium">Copy this address: <span className="font-mono font-semibold text-text-primary break-all select-all">{pageUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span></p>
              )}
              <div className="flex items-center gap-3 mt-2 text-[11px] font-bold uppercase tracking-widest text-text-tertiary">
                <span className="flex-1 h-px bg-border-default" />already in {browserName}?<span className="flex-1 h-px bg-border-default" />
              </div>
            </div>
          )}

          <div className="my-7">
            <div
              ref={googleButtonRef}
              className={`w-full min-h-[44px] flex justify-center ${button === 'loading' && googleClientId ? 'rounded-md bg-surface-raised animate-pulse' : ''} ${buttonFailed ? 'hidden' : ''}`}
              aria-busy={button === 'loading'}
            ></div>
            {buttonFailed && (
              <div className="p-4 bg-status-warning-bg border border-status-warning-text/30 rounded-xl text-center" role="alert">
                <p className="text-sm font-bold text-text-primary">The Google sign-in button didn&apos;t load</p>
                {googleClientId ? (
                  <p className="mt-1 text-xs text-text-secondary leading-relaxed font-medium">
                    Check your internet connection and reload. If you use a content blocker{ios ? ' or Lockdown Mode' : ''}, allow
                    {' '}<span className="font-mono">accounts.google.com</span>, or open this page in {browserName}.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-text-secondary leading-relaxed font-medium">
                    Our server didn&apos;t answer - it may still be waking up. Wait a few seconds and reload.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 py-2.5 px-5 bg-brand hover:bg-brand-hover text-text-on-accent rounded-lg text-sm font-sans font-bold transition-all duration-200 cursor-pointer"
                >
                  Reload page
                </button>
              </div>
            )}
          </div>

          {/* Detection can't catch every app's browser, so phones keep a quiet way out */}
          {!inAppBrowser.detected && onMobile && (
            <div className="-mt-3 mb-6 text-center">
              {!helpOpen ? (
                <button type="button" onClick={() => setHelpOpen(true)} className="text-xs font-semibold text-text-tertiary hover:text-brand cursor-pointer">Trouble signing in?</button>
              ) : (
                <p className="text-xs text-text-secondary leading-relaxed font-medium">
                  If you opened this link from Telegram, Instagram or WhatsApp,{' '}
                  {openLink ? <a href={openLink} className="font-bold text-brand underline underline-offset-2">open it in {browserName}</a> : <>open it in {browserName}</>}
                  {' '}or{' '}
                  <button type="button" onClick={handleCopyLink} className="font-bold text-brand underline underline-offset-2 cursor-pointer">{copied === 'ok' ? 'link copied' : 'copy the link'}</button>
                  {' '}and paste it there.
                </p>
              )}
            </div>
          )}

          <div className="border-t border-border-default pt-5 flex items-center justify-center text-[11px] font-sans font-semibold text-text-tertiary uppercase tracking-widest gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Signed in securely with Google
          </div>
        </div>
      </div>
    </div>
  );
}
