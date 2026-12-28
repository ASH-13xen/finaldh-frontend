import { useEffect, useState } from 'react';
import Icon from '../components/mcq/Icon';
import { Chip, Modal, ActionButton } from '../components/mcq/ui';
import { mcq } from '../lib/mcqApi';
import { KASAUTI_LIVE, INTERVIEW_SECTION_LIVE, useAbhyasLive } from '../lib/features';
import { PRODUCTS } from '../lib/mcqProducts';

// The student's front door. Every product the site has, what each one is for, and one tap to whatever
// they were doing last - so nobody has to guess which "course" to open (the client's complaint).

const SEEN_KEY = 'home_guide_seen_v1';

const STEPS = [
  { icon: 'book', title: 'Read — My PDF Courses', text: 'Your purchased notes. Open a course to read or download its PDFs and see its syllabus.' },
  { icon: 'activity', title: 'Track — Progress Tracker', text: 'Tick off syllabus topics as you finish them, so you always know what is left.' },
  { icon: PRODUCTS.practice.icon, title: `Practise — ${PRODUCTS.practice.name}`, text: `${PRODUCTS.practice.blurb} Questions you get wrong come back for revision.` },
  { icon: PRODUCTS.tests.icon, title: `Test yourself — ${PRODUCTS.tests.name}`, text: `${PRODUCTS.tests.blurb}` },
  { icon: 'mic', title: 'Interview — Abhivyakti', text: 'Mock interview practice built from your DAF. Opens in its own tab.' }
];

function Guide({ onClose }) {
  return (
    <Modal title="How this site works" onClose={onClose} width="max-w-xl" footer={<ActionButton tone="primary" icon="check" onClick={onClose}>Got it</ActionButton>}>
      <p className="text-sm text-text-secondary mb-4 leading-relaxed">Five tools, one order that works well: read, track, practise, test — and the interview at the end. Switch any time from the menu (on a phone, the bar at the bottom).</p>
      <ol className="space-y-3 pb-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="shrink-0 w-9 h-9 rounded-xl bg-accent-soft-bg border border-accent-soft-border text-brand flex items-center justify-center"><Icon name={s.icon} className="w-[18px] h-[18px]" /></span>
            <div>
              <p className="text-sm font-extrabold text-text-primary"><span className="text-text-tertiary mr-1">{i + 1}.</span>{s.title}</p>
              <p className="text-sm text-text-secondary leading-relaxed">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

function ToolCard({ icon, name, tagline, blurb, points, status, primary, secondary, soon, accent }) {
  return (
    <div className={`relative flex flex-col bg-surface border rounded-2xl p-5 md:p-6 transition-all ${accent ? 'border-accent-soft-border shadow-sm' : 'border-border-default'}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="w-11 h-11 rounded-xl bg-accent-soft-bg border border-accent-soft-border text-brand flex items-center justify-center shrink-0"><Icon name={icon} className="w-5 h-5" /></span>
        {soon ? <Chip tone="brand">Coming soon</Chip> : status}
      </div>
      <h3 className="mt-4 font-display font-extrabold text-xl text-text-primary leading-tight">{name}</h3>
      <p className="text-sm font-bold text-brand mt-0.5">{tagline}</p>
      <p className="text-sm text-text-secondary mt-2 leading-relaxed">{blurb}</p>
      {points?.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-2 text-sm text-text-secondary"><Icon name="check" className="w-4 h-4 text-status-success-text shrink-0 mt-0.5" />{p}</li>
          ))}
        </ul>
      )}
      {/* pushed to the bottom so the buttons line up across cards, with at least 1.25rem above */}
      <div className="mt-auto pt-5">
        <div className="pt-4 border-t border-border-subtle flex flex-wrap gap-2">
          {primary}
          {secondary}
        </div>
      </div>
    </div>
  );
}

export default function StudentHome({ user, setActiveTab }) {
  const abhyasOpen = useAbhyasLive() || !!user?.isAdmin;
  const kasautiOpen = KASAUTI_LIVE || !!user?.isAdmin;
  const mcqOpen = abhyasOpen || kasautiOpen;
  const [overview, setOverview] = useState(null);
  const [practice, setPractice] = useState(null);
  const [practiceSubjects, setPracticeSubjects] = useState(null);
  const [testSubjects, setTestSubjects] = useState(null);
  const [guide, setGuide] = useState(() => { try { return !localStorage.getItem(SEEN_KEY); } catch { return false; } });

  useEffect(() => {
    if (!mcqOpen) return undefined;
    let cancelled = false;
    Promise.allSettled([mcq('/overview'), mcq('/practice/summary'), mcq('/practice/subjects'), mcq('/subjects')]).then(([o, p, ps, ts]) => {
      if (cancelled) return;
      if (o.status === 'fulfilled') setOverview(o.value);
      if (p.status === 'fulfilled') setPractice(p.value);
      if (ps.status === 'fulfilled') setPracticeSubjects(ps.value.subjects || []);
      if (ts.status === 'fulfilled') setTestSubjects(ts.value.subjects || []);
    });
    return () => { cancelled = true; };
  }, [mcqOpen]);

  const closeGuide = () => { setGuide(false); try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked */ } };
  const firstName = (user?.fullName || user?.name || '').split(' ')[0];
  const courses = user?.ownedCourseIds?.length || 0;
  const openInterview = () => {
    const win = window.open(`${window.location.pathname}${window.location.search}#interview_home`, '_blank');
    if (!win) setActiveTab('interview_home');
  };

  // "Continue" strip: whatever is unfinished or due, most urgent first
  const continueItems = [];
  for (const a of (overview?.inProgress || []).slice(0, 2)) {
    const isPractice = a.source === 'bank' || a.source === 'mastery';
    continueItems.push({
      key: `a-${a.attemptId}`,
      icon: isPractice ? PRODUCTS.practice.icon : PRODUCTS.tests.icon,
      title: a.title,
      text: `${a.answered}/${a.total} answered${a.serverDeadline ? ' · timer running' : ''}`,
      action: 'Resume',
      go: () => { sessionStorage.setItem('mcq_resume', a.attemptId); setActiveTab(isPractice ? PRODUCTS.practice.tab : PRODUCTS.tests.tab); }
    });
  }
  if (practice?.totals?.due > 0) {
    continueItems.push({ key: 'due', icon: 'repeat', title: `${practice.totals.due} question${practice.totals.due === 1 ? '' : 's'} due for revision`, text: 'Spaced revision keeps them in memory', action: 'Revise', go: () => setActiveTab(PRODUCTS.practice.tab) });
  }
  if (courses > 0 && continueItems.length < 3) {
    continueItems.push({ key: 'courses', icon: 'book', title: 'Your PDF courses', text: `${courses} course${courses === 1 ? '' : 's'} unlocked`, action: 'Open', go: () => setActiveTab('student') });
  }

  const ownedPractice = (practiceSubjects || []).filter((s) => s.isOwned).length;
  const ownedTests = (testSubjects || []).filter((s) => s.isOwned).length;
  const streak = practice?.streak?.streak || 0;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-brand uppercase tracking-wider">The Dark Horse UPSC</p>
          <h1 className="text-3xl md:text-4xl font-display font-extrabold text-text-primary tracking-tight mt-1">{firstName ? `Hi ${firstName},` : 'Welcome,'} what's next?</h1>
          <p className="text-base text-text-secondary mt-2 max-w-2xl">Everything you have is here. Pick up where you left off, or choose a tool below.</p>
        </div>
        <ActionButton icon="help" tone="soft" onClick={() => setGuide(true)}>How this site works</ActionButton>
      </header>

      {continueItems.length > 0 && (
        <section aria-label="Continue">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-3">Continue</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {continueItems.slice(0, 3).map((c) => (
              <button key={c.key} type="button" onClick={c.go} className="group text-left flex items-center gap-3 bg-surface border border-border-default hover:border-brand rounded-2xl p-4 transition-all cursor-pointer">
                <span className="w-10 h-10 rounded-xl bg-sunken text-brand flex items-center justify-center shrink-0"><Icon name={c.icon} className="w-5 h-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold text-text-primary truncate">{c.title}</span>
                  <span className="block text-xs text-text-tertiary truncate">{c.text}</span>
                </span>
                <span className="text-sm font-bold text-brand flex items-center gap-1 group-hover:gap-2 transition-all">{c.action}<Icon name="arrowRight" className="w-4 h-4" /></span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Your tools">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary mb-3">Your tools</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <ToolCard
            icon="book" name="My PDF Courses" tagline="Read and download your notes"
            blurb="Every course you bought: open it to read or download its PDFs and see the syllabus it covers."
            status={courses ? <Chip tone="success"><Icon name="check" className="w-3 h-3" /> {courses} unlocked</Chip> : <Chip>None yet</Chip>}
            primary={<ActionButton tone="primary" icon="arrowRight" onClick={() => setActiveTab('student')}>Open my courses</ActionButton>}
            secondary={<ActionButton tone="secondary" onClick={() => setActiveTab('purchase_courses')}>Buy courses</ActionButton>}
          />
          <ToolCard
            icon={PRODUCTS.practice.icon} name={PRODUCTS.practice.name} tagline={PRODUCTS.practice.tagline} accent
            blurb={PRODUCTS.practice.blurb} points={PRODUCTS.practice.points} soon={!abhyasOpen}
            status={practiceSubjects && (ownedPractice
              ? <Chip tone="success">{streak > 0 ? `${streak}-day streak` : `${ownedPractice} subject${ownedPractice === 1 ? '' : 's'}`}</Chip>
              : <Chip>{practiceSubjects.length} subject{practiceSubjects.length === 1 ? '' : 's'}</Chip>)}
            primary={abhyasOpen && <ActionButton tone="primary" icon="arrowRight" onClick={() => setActiveTab(PRODUCTS.practice.tab)}>Start practising</ActionButton>}
          />
          <ToolCard
            icon={PRODUCTS.tests.icon} name={PRODUCTS.tests.name} tagline={PRODUCTS.tests.tagline} accent
            blurb={PRODUCTS.tests.blurb} points={PRODUCTS.tests.points} soon={!kasautiOpen}
            status={testSubjects && (ownedTests ? <Chip tone="success">{ownedTests} subject{ownedTests === 1 ? '' : 's'}</Chip> : <Chip>{testSubjects.length} subject{testSubjects.length === 1 ? '' : 's'}</Chip>)}
            primary={kasautiOpen && <ActionButton tone="primary" icon="arrowRight" onClick={() => setActiveTab(PRODUCTS.tests.tab)}>See the tests</ActionButton>}
          />
          <ToolCard
            icon="activity" name="Progress Tracker" tagline="Know what is left"
            blurb="Tick off syllabus topics as you finish them. Your courses' syllabus, in one checklist."
            primary={<ActionButton tone="secondary" icon="arrowRight" onClick={() => setActiveTab('progress')}>Open tracker</ActionButton>}
          />
          {(INTERVIEW_SECTION_LIVE || user?.isAdmin) && (
            <ToolCard
              icon="mic" name="Abhivyakti" tagline="Interview preparation"
              blurb="Mock interview practice from your DAF: predicted questions, a question bank and timed answers with feedback."
              primary={<ActionButton tone="secondary" icon="external" onClick={openInterview}>Open (new tab)</ActionButton>}
            />
          )}
          <ToolCard
            icon="award" name="Buy & Plans" tagline={KASAUTI_LIVE ? 'PDF courses, Abhyas, Kasauti' : 'PDF courses, Abhyas'}
            blurb="Everything you can buy, grouped by product, and the status of any payment waiting for verification."
            primary={<ActionButton tone="secondary" icon="arrowRight" onClick={() => setActiveTab('purchase_courses')}>See plans</ActionButton>}
          />
        </div>
      </section>

      {guide && <Guide onClose={closeGuide} />}
    </div>
  );
}
