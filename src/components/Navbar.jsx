import { useState, useEffect, useRef } from 'react';
import { gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { useTheme } from '../contexts/ThemeContext';
import InboxBell from './InboxBell';
import { KASAUTI_LIVE, INTERVIEW_SECTION_LIVE, newStudentLayout, abhyasLive, useAbhyasLive } from '../lib/features';
import { PRODUCTS } from '../lib/mcqProducts';
import { useFocusMode } from '../lib/focusMode';
import Icon from './mcq/Icon';

const buttonClass = (active) =>
  `text-[9px] sm:text-xs font-sans font-semibold px-1.5 py-0.5 sm:px-3 sm:py-1.5 rounded-md md:rounded-lg transition-all duration-200 cursor-pointer whitespace-nowrap ${
    active ? 'bg-brand text-text-on-accent shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-raised'
  }`;

// The admin side menu (desktop): every link, one per row, so nothing hides off-screen.
const sideButtonClass = (active) =>
  `w-full text-left text-[13px] font-sans font-semibold px-3 py-2 rounded-lg transition-colors duration-150 cursor-pointer flex items-center ${
    active ? 'bg-brand text-text-on-accent shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-raised'
  }`;
// Everyone signed in gets the side menu on desktop/iPad; it is this wide (DashboardSection leaves room).
export const ADMIN_SIDEBAR_PAD = 'md:pl-60';
export const SIDEBAR_PAD = ADMIN_SIDEBAR_PAD;

const soonChip = (
  <span className="ml-1.5 inline-flex items-center px-1.5 rounded-full bg-accent-soft-bg border border-accent-soft-border text-brand text-[9px] font-extrabold uppercase tracking-wider align-middle">Soon</span>
);

const mobileButtonClass = (active) =>
  `w-full text-left font-sans font-semibold px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-between border ${
    active ? 'bg-brand text-text-on-accent border-brand shadow-sm' : 'text-text-secondary hover:text-text-primary hover:bg-surface-raised border-border-default'
  }`;

// Students' links in the layout they had before the Abhyas/Kasauti work (see NEW_STUDENT_LAYOUT): in the top bar,
// with the MCQ section marked "Soon" - or, once an admin makes Abhyas live, a link to Abhyas in its place.
const smallChip = 'ml-1 sm:ml-1.5 inline-flex items-center px-1 sm:px-1.5 rounded-full bg-accent-soft-bg border border-accent-soft-border text-brand text-[7px] sm:text-[9px] font-extrabold uppercase tracking-wider align-middle';
const previousStudentLinks = () => {
  const links = [
    { key: 'student', target: 'student', match: (t) => t === 'student', label: <><span className="hidden sm:inline">Student's </span>Dashboard</> },
    { key: 'progress', target: 'progress', match: (t) => t === 'progress', label: 'Progress' },
    abhyasLive()
      ? { key: 'abhyas', target: PRODUCTS.practice.tab, match: (t) => t?.startsWith(PRODUCTS.practice.tab), label: <>{PRODUCTS.practice.name}<span className={smallChip}>New</span></> }
      : { key: 'mcq', target: 'mcq_tests', match: (t) => t?.startsWith('mcq_'), label: <>MCQ Tests<span className={smallChip}>Soon</span></> }
  ];
  if (INTERVIEW_SECTION_LIVE) {
    links.push({
      key: 'interview',
      target: 'interview_home',
      match: (t) => t?.startsWith('interview_'),
      label: (
        <>
          Abhivyakti
          <span className={smallChip}>Interview</span>
          <svg viewBox="0 0 24 24" aria-label="opens in a new window" className="inline-block ml-1 w-3 h-3 -mt-0.5 opacity-70" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
        </>
      )
    });
  }
  links.push({ key: 'purchase', target: 'purchase_courses', match: (t) => t === 'purchase_courses', label: <><span className="hidden sm:inline">Purchase </span>Courses</> });
  return links;
};

const getNavLinks = (user, pendingReports = 0, pendingDafs = 0) => {
  if (!user) return [];
  if (!newStudentLayout(user)) return previousStudentLinks();

  // The student side: one entry per product, with a line saying what it is for, so it is always clear
  // which part of the site does what (the client's "students don't know which course to use how").
  const abhyasSoon = !abhyasLive() && !user.isAdmin;
  const kasautiSoon = !KASAUTI_LIVE && !user.isAdmin;
  const links = [
    // Canvas idea 1: "Today" on its own at the top, then one heading per kind of work
    { key: 'home', group: '', target: 'home', match: (t) => t === 'home', icon: 'calendar', text: 'Today', sub: 'What to do next' },
    { key: 'student', group: 'Study', target: 'student', match: (t) => t === 'student', icon: 'book', text: 'My courses', short: 'Courses', sub: 'PDF notes to download' },
    { key: 'progress', group: 'Study', target: 'progress', match: (t) => t === 'progress', icon: 'activity', text: 'Syllabus tracker', short: 'Tracker', sub: 'Tick off what you read' },
    { key: 'abhyas', group: 'Practise', target: PRODUCTS.practice.tab, match: (t) => t === PRODUCTS.practice.tab, icon: PRODUCTS.practice.icon, text: PRODUCTS.practice.name, sub: 'Topic-wise questions', badge: abhyasSoon ? soonChip : null },
    { key: 'mcq', group: 'Practise', target: PRODUCTS.tests.tab, match: (t) => t?.startsWith('mcq_') && t !== PRODUCTS.practice.tab, icon: PRODUCTS.tests.icon, text: PRODUCTS.tests.name, sub: kasautiSoon ? 'Full tests · coming soon' : 'Full tests' }
  ];

  // Mock Interview: admins only until INTERVIEW_SECTION_LIVE.
  if (INTERVIEW_SECTION_LIVE || user.isAdmin) {
    links.push({
      key: 'interview',
      group: 'Interview',
      target: 'interview_home',
      match: (t) => t?.startsWith('interview_'),
      icon: 'mic',
      text: 'Abhivyakti',
      sub: 'Interview prep · new tab',
      badge: (
        <>
          <svg viewBox="0 0 24 24" aria-label="opens in a new window" className="inline-block ml-1 w-3 h-3 -mt-0.5 opacity-70" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
          {!INTERVIEW_SECTION_LIVE && (
            <span className="ml-1.5 inline-flex items-center px-1.5 rounded-full bg-accent-soft-bg border border-accent-soft-border text-brand text-[9px] font-extrabold uppercase tracking-wider align-middle">Admins</span>
          )}
        </>
      )
    });
  }

  if (!user.isAdmin) {
    links.push({ key: 'purchase', group: 'Account', target: 'purchase_courses', match: (t) => t === 'purchase_courses', icon: 'award', text: 'Buy & Plans', short: 'Buy', sub: KASAUTI_LIVE ? 'Courses, subjects, tests' : 'Courses and subjects' });
  }
  for (const l of links) l.label = <>{l.text}{l.badge}</>;

  if (user.isAdmin) {
    links.push(
      {
        key: 'daf_checks',
        admin: true,
        target: 'admin_daf',
        match: (t) => t === 'admin_daf',
        label: (
          <>
            DAF<span className="hidden sm:inline"> Checks</span>
            {pendingDafs > 0 && (
              <span className="ml-1.5 inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-status-danger-text text-white text-[9px] font-extrabold" title={`${pendingDafs} DAF(s) waiting for verification`}>
                {pendingDafs}
              </span>
            )}
          </>
        )
      },
      {
        key: 'manage',
        admin: true,
        target: 'manage_courses',
        match: (t) => t === 'manage_courses',
        label: <><span className="hidden sm:inline">Manage </span>Courses</>
      },
      {
        key: 'progress_data',
        admin: true,
        target: 'admin_progress_data',
        match: (t) => t === 'admin_progress_data',
        label: <><span className="hidden sm:inline">Progress </span>Data</>
      },
      {
        key: 'progress_builder',
        admin: true,
        target: 'admin_progress_builder',
        match: (t) => t === 'admin_progress_builder',
        label: <><span className="hidden sm:inline">Progress </span>Builder</>
      },
      {
        key: 'manage_mcq',
        admin: true,
        target: 'admin_mcq_data',
        match: (t) => t === 'admin_mcq_data',
        label: (
          <>
            <span className="hidden sm:inline">Manage </span>MCQ
            {pendingReports > 0 && (
              <span className="ml-1.5 inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-status-danger-text text-white text-[9px] font-extrabold" title={`${pendingReports} reported question(s) waiting`}>
                {pendingReports}
              </span>
            )}
          </>
        )
      },
      {
        key: 'requests',
        admin: true,
        target: 'admin_purchases',
        match: (t) => t === 'admin_purchases',
        label: <><span className="hidden sm:inline">Purchase </span>Requests</>
      },
      {
        key: 'admin_view',
        admin: true,
        target: 'admin_view',
        match: (t) => t === 'admin_view',
        label: <><span className="hidden sm:inline">Admin </span>View</>
      },
      {
        key: 'contact_users',
        admin: true,
        target: 'admin_contact_users',
        match: (t) => t === 'admin_contact_users',
        label: <><span className="hidden sm:inline">Contact </span>User</>
      }
    );
  }

  return links;
};

// Custom click outside hook to close mobile dropdown
function useClickOutside(ref, handler) {
  useEffect(() => {
    const listener = (event) => {
      if (!ref.current || ref.current.contains(event.target)) {
        return;
      }
      handler(event);
    };
    document.addEventListener('mousedown', listener);
    document.addEventListener('touchstart', listener);
    return () => {
      document.removeEventListener('mousedown', listener);
      document.removeEventListener('touchstart', listener);
    };
  }, [ref, handler]);
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="relative w-7 h-7 md:w-8 md:h-8 flex items-center justify-center rounded-full border border-border-default text-text-secondary hover:text-text-primary hover:bg-surface-raised transition-all duration-200 cursor-pointer shrink-0"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        className={`w-3.5 h-3.5 md:w-4 md:h-4 absolute transition-all duration-300 ${isDark ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'}`}
      >
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
      <svg
        xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        className={`w-3.5 h-3.5 md:w-4 md:h-4 absolute transition-all duration-300 ${isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'}`}
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  );
}

// Admins, on every page: AI can't be used (say the Gemini account is out of credits) and/or uploaded DAFs are
// waiting to be read - with Add credits and a way to DAF Checks' Redo with AI.
function AdminAiAlert({ alert, onOpen }) {
  const aiOff = !!(alert.ai?.configured && alert.ai.available === false);
  if (!aiOff && !alert.unread) return null;
  return (
    <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-400/10 dark:border-rose-400/30 px-3 py-2.5 text-xs">
      {aiOff && <p className="font-bold text-status-danger-text">AI is off{alert.ai.billingBlocked ? ' — Gemini needs credits' : ''}</p>}
      {aiOff && <p className="mt-0.5 text-text-secondary leading-snug">DAF reading, AI answers and feedback don’t work until it’s back.</p>}
      {alert.unread > 0 && <p className={`${aiOff ? 'mt-1.5 ' : ''}font-semibold text-text-primary`}>{alert.unread} DAF{alert.unread === 1 ? '' : 's'} waiting to be read</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {aiOff && <a href="https://ai.studio/spend" target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-brand text-text-on-accent font-bold">Add credits</a>}
        {alert.unread > 0 && <button type="button" onClick={onOpen} className="px-2.5 py-1 rounded-lg border border-border-default bg-surface font-bold text-text-primary cursor-pointer">Redo with AI</button>}
      </div>
    </div>
  );
}

export default function Navbar({ user, onLogout, activeTab, setActiveTab }) {
  useAbhyasLive(); // redraw the links when Abhyas is opened or hidden
  // Admins see how many student question reports are waiting, as a badge on "Manage MCQ".
  const [pendingReports, setPendingReports] = useState(0);
  useEffect(() => {
    if (!user?.isAdmin) return undefined;
    let cancelled = false;
    const load = () => fetch('/api/mcq/admin/reports/count', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d) setPendingReports(d.pending); })
      .catch(() => {});
    load();
    const id = setInterval(load, 120000);
    return () => { cancelled = true; clearInterval(id); };
  }, [user?.isAdmin, activeTab]);

  // ...and how many uploaded DAFs are waiting for verification, on "DAF Checks".
  const [pendingDafs, setPendingDafs] = useState(0);
  // ...and whether AI can be used, with how many uploads are waiting to be read (a warning on every page).
  const [aiAlert, setAiAlert] = useState({ unread: 0, ai: null });
  useEffect(() => {
    if (!user?.isAdmin) return undefined;
    let cancelled = false;
    const load = () => fetch('/api/interview/admin/daf?status=pending', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        setPendingDafs(d.counts?.pending || 0);
        setAiAlert({ unread: d.counts?.unread || 0, ai: d.ai || null });
      })
      .catch(() => {});
    load();
    const id = setInterval(load, 120000);
    // The DAF Checks page announces the new counts whenever it reloads its list.
    const onCount = (e) => setPendingDafs(Number(e.detail) || 0);
    const onAi = (e) => setAiAlert({ unread: Number(e.detail?.unread) || 0, ai: e.detail?.ai || null });
    window.addEventListener('daf-pending', onCount);
    window.addEventListener('daf-ai', onAi);
    return () => { cancelled = true; clearInterval(id); window.removeEventListener('daf-pending', onCount); window.removeEventListener('daf-ai', onAi); };
  }, [user?.isAdmin, activeTab]);

  const links = getNavLinks(user, pendingReports, pendingDafs);
  const activeKey = links.find((l) => l.match(activeTab))?.key;

  // Clicking the section you are already in returns to its start (the MCQ area is several screens deep
  // and otherwise ignores a click on its own nav link).
  const goToLink = (link) => {
    if ((link.key === 'mcq' || link.key === 'abhyas') && link.key === activeKey) window.dispatchEvent(new CustomEvent('mcq:home'));
    // Interview Prep opens in its own window; if the browser blocks that, it opens here instead.
    if (link.key === 'interview') {
      const win = window.open(`${window.location.pathname}${window.location.search}#${link.target}`, '_blank');
      if (win) return;
    }
    setActiveTab(link.target);
  };
  const navRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const hasAnimated = useRef(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // The bar's height, for the admin side menu that sits under it.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return undefined;
    const setHeight = () => document.documentElement.style.setProperty('--nav-h', `${el.offsetHeight}px`);
    setHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setHeight) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  useEffect(() => {
    if (hasAnimated.current || !navRef.current) return;
    hasAnimated.current = true;
    if (prefersReducedMotion()) return;
    gsap.from(navRef.current, { opacity: 0, y: -8, duration: 0.35, ease: 'power2.out' });
  }, []);

  // Close mobile menu on click outside
  useClickOutside(mobileMenuRef, () => {
    setMobileMenuOpen(false);
  });

  const handleLogoClick = () => {
    setMobileMenuOpen(false);
    if (user) {
      setActiveTab(user.isAdmin ? 'manage_courses' : newStudentLayout(user) ? 'home' : 'student');
    } else {
      setActiveTab('login');
    }
  };

  const focus = useFocusMode();
  const newLayout = newStudentLayout(user);
  const studentLinks = links.filter((l) => !l.admin);
  const groupsOf = (items) => items.reduce((acc, l) => {
    const g = acc.find(([name]) => name === l.group);
    if (g) g[1].push(l); else acc.push([l.group, [l]]);
    return acc;
  }, []);
  const sideGroups = !user || focus || !newLayout
    ? []
    : user.isAdmin
      ? [['Student side', studentLinks], ['Admin', links.filter((l) => l.admin)]]
      : groupsOf(studentLinks);
  // Phones: the five places students use most, always one tap away at the bottom of the screen
  const tabBar = user && !user.isAdmin && !focus && newLayout ? ['home', 'student', abhyasLive() ? 'abhyas' : 'progress', 'interview', 'purchase'].map((k) => links.find((l) => l.key === k)).filter(Boolean) : [];

  return (
    <>
    <nav ref={navRef} className="w-full bg-surface border-b border-border-default px-4 md:px-6 py-3 md:py-4 flex items-center justify-between sticky top-0 z-50">
      {/* Brand logo & title */}
      <div className="flex items-center gap-1.5 sm:gap-4 md:gap-6 min-w-0 flex-1">
        <div onClick={handleLogoClick} className="flex items-center gap-1.5 md:gap-3 cursor-pointer shrink-0">
          <img src="/logodh1.jpg" alt="Dark Horse UPSC" className="w-7 h-7 md:w-9 md:h-9 rounded-full object-cover border border-border-default shrink-0" />
          <span className="font-display font-semibold text-text-primary tracking-tight text-sm md:text-lg whitespace-nowrap hidden sm:inline">The Dark Horse UPSC</span>
          <span className="font-display font-semibold text-text-primary tracking-tight text-sm md:text-lg whitespace-nowrap sm:hidden">Dark Horse</span>
        </div>

        {/* Navigation Links - Desktop Only */}
        {user && (
          // The previous student layout: the links in the bar. The new layout has them in the side menu.
          <div className={`${newLayout ? 'hidden' : 'hidden md:flex'} items-center gap-2 border-l border-border-default pl-6 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
            {links.map((link) => (
              <button
                key={link.key}
                onClick={() => goToLink(link)}
                className={buttonClass(link.key === activeKey)}
              >
                {link.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Profile details, theme toggle & Logout / Sign In */}
      <div ref={mobileMenuRef} className="flex items-center gap-1.5 sm:gap-3 relative shrink-0 ml-3">
        <ThemeToggle />
        {user && <InboxBell user={user} />}
        {user ? (
          <>
            {user.isAdmin && (
              <span className="hidden md:inline-block px-2 py-1 bg-status-danger-bg border border-status-danger-text/30 text-status-danger-text rounded-lg text-[10px] font-sans font-extrabold uppercase tracking-wide whitespace-nowrap">
                Admin Mode Active
              </span>
            )}
            <img
              src={user.picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`}
              alt={user.name}
              className="hidden md:block w-8 h-8 rounded-full border border-border-default object-cover"
            />
            <button
              onClick={onLogout}
              className="hidden md:flex items-center gap-1.5 py-1.5 px-3 text-text-secondary hover:text-text-primary hover:bg-surface-raised border border-border-default rounded-lg text-xs font-sans font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              <span>Sign Out</span>
            </button>

            {/* Hamburger Menu Toggle - Mobile Only */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-1.5 rounded-lg border border-border-default text-text-secondary hover:text-text-primary hover:bg-surface-raised transition duration-200 cursor-pointer shrink-0"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
              )}
            </button>

            {/* Mobile Dropdown Panel */}
            {mobileMenuOpen && (
              <div className="absolute top-[calc(100%+12px)] right-0 w-64 bg-surface border border-border-default rounded-2xl shadow-2xl p-4 md:hidden flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-200 z-50">
                {user.isAdmin && (
                  <div className="px-3 py-1.5 bg-status-danger-bg border border-status-danger-text/25 text-status-danger-text rounded-xl text-[9px] font-sans font-extrabold uppercase tracking-wide text-center">
                    Admin Mode Active
                  </div>
                )}
                {user.isAdmin && <AdminAiAlert alert={aiAlert} onOpen={() => { setActiveTab('admin_daf'); setMobileMenuOpen(false); }} />}
                
                <div className="flex flex-col gap-2">
                  {links.map((link) => (
                    <button
                      key={link.key}
                      onClick={() => {
                        goToLink(link);
                        setMobileMenuOpen(false);
                      }}
                      className={mobileButtonClass(link.key === activeKey)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {link.icon && <Icon name={link.icon} className="w-4 h-4 shrink-0" />}
                        <span className="min-w-0">
                          <span className="block text-sm">{link.label}</span>
                          {link.sub && !link.admin && <span className={`block text-[11px] font-medium ${link.key === activeKey ? 'opacity-80' : 'text-text-tertiary'}`}>{link.sub}</span>}
                        </span>
                      </span>
                      {link.key === activeKey && (
                        <span className="w-1.5 h-1.5 rounded-full bg-text-on-accent animate-pulse"></span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="border-t border-border-default pt-4 flex flex-col gap-3">
                  <div className="flex items-center gap-2 px-1">
                    <img
                      src={user.picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`}
                      alt={user.name}
                      className="w-8 h-8 rounded-full border border-border-default object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-text-primary truncate">{user.name}</p>
                      <p className="text-[9px] text-text-tertiary truncate">{user.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-4 text-status-danger-text bg-status-danger-bg hover:bg-status-danger-bg/80 border border-status-danger-text/20 rounded-xl text-xs font-sans font-bold transition-all duration-200 cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button
            onClick={() => setActiveTab('login')}
            className="flex items-center gap-1.5 py-1.5 px-3.5 bg-brand hover:bg-brand-hover text-text-on-accent rounded-lg text-xs font-sans font-bold transition-all duration-200 cursor-pointer shadow-sm whitespace-nowrap"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
            <span>Sign In</span>
          </button>
        )}
      </div>
    </nav>

    {/* Desktop / iPad: every link in a side menu under the bar, all visible at once. */}
    {sideGroups.length > 0 && (
      <aside
        className="hidden md:flex fixed left-0 z-40 w-60 flex-col bg-surface border-r border-border-default overflow-y-auto"
        style={{ top: 'var(--nav-h, 69px)', height: 'calc(100vh - var(--nav-h, 69px))' }}
        aria-label={user?.isAdmin ? 'Admin menu' : 'Main menu'}
      >
        <div className="p-3 flex flex-col gap-4">
          {user?.isAdmin && <AdminAiAlert alert={aiAlert} onOpen={() => setActiveTab('admin_daf')} />}
          {sideGroups.map(([title, items]) => (
            <div key={title}>
              {title && <p className="px-3 mb-1.5 text-[10px] font-sans font-extrabold uppercase tracking-wider text-text-tertiary">{title}</p>}
              <div className="flex flex-col gap-0.5">
                {items.map((link) => {
                  const active = link.key === activeKey;
                  return (
                    <button key={link.key} type="button" onClick={() => goToLink(link)} className={sideButtonClass(active)} aria-current={active ? 'page' : undefined}>
                      {link.icon && <Icon name={link.icon} className="w-4 h-4 shrink-0 mr-2.5" />}
                      <span className="min-w-0">
                        <span className="block">{link.label}</span>
                        {link.sub && !link.admin && !user?.isAdmin && <span className={`block text-[11px] font-medium leading-snug ${active ? 'opacity-85' : 'text-text-tertiary'}`}>{link.sub}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {!user?.isAdmin && (
            <p className="px-3 pt-1 text-[13px] leading-snug text-text-secondary">
              Stuck? Message <a href="https://t.me/tdhadmin" target="_blank" rel="noopener noreferrer" className="font-bold text-text-primary hover:text-brand">@TDHadmin</a> on Telegram.
            </p>
          )}
        </div>
      </aside>
    )}

    {/* Phones: bottom tab bar */}
    {tabBar.length > 0 && (
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-surface/95 backdrop-blur border-t border-border-default pb-[env(safe-area-inset-bottom)]" aria-label="Main sections">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${tabBar.length}, minmax(0, 1fr))` }}>
          {tabBar.map((link) => {
            const active = link.key === activeKey;
            return (
              <button key={link.key} type="button" onClick={() => goToLink(link)} aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold cursor-pointer ${active ? 'text-brand' : 'text-text-tertiary'}`}>
                <span className={`flex items-center justify-center w-10 h-7 rounded-full ${active ? 'bg-accent-soft-bg' : ''}`}><Icon name={link.icon} className="w-[18px] h-[18px]" /></span>
                <span className="truncate max-w-full px-1">{link.short || link.text}</span>
              </button>
            );
          })}
        </div>
      </nav>
    )}
    </>
  );
}
