import { useEffect, useState } from 'react';
import { mcq, errorMessage } from '../lib/mcqApi';
import { KASAUTI_LIVE, INTERVIEW_SECTION_LIVE, useAbhyasLive } from '../lib/features';
import { PRODUCTS } from '../lib/mcqProducts';
import { ToastProvider, useToast } from '../components/Toast';
import { PageIntro, NextStep, StepButton, ProgressRing, SectionLabel, WaitingCard, PartRow, PROGRESS_OPEN_KEY } from '../components/today/TodayUI';

// "Today": the student's front door in the one-clear-next-step layout (canvas idea 1). It picks the single most
// useful thing to do now from what the student has (an unfinished session, Abhyas' own suggestion, the next
// unfinished syllabus unit, their PDFs), shows two or three more under "Also waiting for you", and lists every
// part of the site with its status, so nobody has to guess which part does what.

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function Today({ user, setActiveTab }) {
  const toast = useToast();
  const abhyasOpen = useAbhyasLive() || !!user?.isAdmin;
  const kasautiOpen = KASAUTI_LIVE || !!user?.isAdmin;
  const interviewOpen = INTERVIEW_SECTION_LIVE || !!user?.isAdmin;
  const [summary, setSummary] = useState(null);
  const [subjects, setSubjects] = useState(null);
  const [tracker, setTracker] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const progress = fetch('/api/progress/summary', { headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` } })
      .then((r) => (r.ok ? r.json() : null));
    Promise.allSettled([
      abhyasOpen ? mcq('/practice/summary') : Promise.resolve(null),
      abhyasOpen ? mcq('/practice/subjects') : Promise.resolve(null),
      progress
    ]).then(([sum, subs, prog]) => {
      if (cancelled) return;
      if (sum.status === 'fulfilled' && sum.value?.totals) setSummary(sum.value);
      if (subs.status === 'fulfilled' && Array.isArray(subs.value?.subjects)) setSubjects(subs.value.subjects);
      // A server from before /progress/summary answers with something else: treat it as "no tracker data"
      if (prog.status === 'fulfilled' && Array.isArray(prog.value?.courses)) setTracker(prog.value.courses);
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, [abhyasOpen]);

  const firstName = (user?.fullName || user?.name || '').split(' ')[0];
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const courses = user?.ownedCourseIds?.length || 0;
  const ownedSubjects = (subjects || []).filter((s) => s.isOwned).length;
  const practised = summary?.totals?.questionsSeen || 0;

  const openPractice = () => setActiveTab(PRODUCTS.practice.tab);
  const resume = (attemptId) => {
    try { sessionStorage.setItem('mcq_resume', attemptId); } catch { /* storage blocked */ }
    openPractice();
  };
  // Start an Abhyas session here, then open it (the same request Abhyas' own buttons send)
  const startPractice = async (body) => {
    setBusy(true);
    try {
      const data = await mcq('/practice/start', { method: 'POST', body: { count: 20, ...body } });
      resume(data.attemptId);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };
  const openTracker = (courseId, fileIndex) => {
    try { sessionStorage.setItem(PROGRESS_OPEN_KEY, JSON.stringify({ courseId, fileIndex })); } catch { /* storage blocked */ }
    setActiveTab('progress');
  };
  const openInterview = () => {
    const win = window.open(`${window.location.pathname}${window.location.search}#interview_home`, '_blank');
    if (!win) setActiveTab('interview_home');
  };

  // ---------- every candidate for "next step", most useful first ----------
  const steps = [];
  const goalRing = summary?.goal?.target > 0
    ? <><ProgressRing value={summary.goal.today} max={summary.goal.target} big={summary.goal.today} small={`of ${summary.goal.target} today`} label={`${summary.goal.today} of ${summary.goal.target} questions done today`} />
      {summary.streak?.streak > 0 && <p className="text-sm font-bold text-brand">{plural(summary.streak.streak, 'day')} in a row</p>}</>
    : summary?.streak?.streak > 0
      ? <p className="text-center"><span className="block font-display text-5xl font-bold text-text-primary">{summary.streak.streak}</span><span className="text-sm font-bold text-brand">{summary.streak.streak === 1 ? 'day' : 'days'} in a row</span></p>
      : null;

  if (abhyasOpen && summary) {
    const open = summary.open?.[0];
    if (open) {
      steps.push({ key: 'resume', kind: PRODUCTS.practice.name, title: `Finish “${open.label}”`, text: `${open.answered} of ${open.total} answered. Your answers so far are saved.`, action: 'Resume', go: () => resume(open.attemptId), aside: goalRing });
    }
    const mostDue = [...(subjects || [])].sort((a, b) => (b.progress?.due || 0) - (a.progress?.due || 0))[0];
    for (const n of summary.next || []) {
      if (n.kind === 'weakmix') steps.push({ key: 'weakmix', kind: PRODUCTS.practice.name, title: `Fix your weak areas in ${n.subject}`, text: '20 questions: your mistakes, what is due for revision and your weakest subtopics, mixed. About 18 minutes.', action: 'Start · 20 questions', go: () => startPractice({ subject: n.subject, which: 'weak' }), aside: goalRing });
      if (n.kind === 'due' && mostDue?.progress?.due) steps.push({ key: 'due', kind: 'Revision', title: `Revise ${plural(n.count, 'question')} due today`, text: 'They come back just before you would forget them. Right again, and they are locked in.', action: 'Revise now', go: () => startPractice({ subject: mostDue.subject, which: 'due' }), aside: goalRing });
      if (n.kind === 'weak') steps.push({ key: 'weak', kind: PRODUCTS.practice.name, title: n.label, text: `${n.subject} · ${n.topic}. Practise the questions you got wrong here.`, action: 'Practise', go: () => startPractice({ subject: n.subject, topic: n.topic, subtopic: n.subtopic, which: 'mistakes' }), aside: goalRing });
      if (n.kind === 'continue') steps.push({ key: 'continue', kind: PRODUCTS.practice.name, title: `Practise ${n.subject} · ${n.subtopic}`, text: `${n.topic}: 20 questions you have not seen yet, about 18 minutes.`, action: 'Start · 20 questions', go: () => startPractice({ subject: n.subject, topic: n.topic, subtopic: n.subtopic, which: 'new' }), aside: goalRing });
    }
    if (!practised && !open && subjects?.length) {
      steps.push({
        key: 'try', kind: PRODUCTS.practice.name,
        title: ownedSubjects ? `Start practising: ${plural(ownedSubjects, 'subject')} ready` : `Try ${PRODUCTS.practice.name}: past questions, topic by topic`,
        text: ownedSubjects
          ? 'Pick a topic, answer, and see why each answer is right. Wrong answers come back for revision.'
          : `The first questions of every subtopic are free in all ${plural(subjects.length, 'subject')}. Answer, see why it is right, and how others answered.`,
        action: 'Choose a subject', go: openPractice
      });
    }
  }

  // The next unfinished unit of each tracker, the course with the most done first (where the student is)
  const trackerFiles = (tracker || []).flatMap((c) => c.files.filter((f) => f.next).map((f) => ({ course: c, file: f })))
    .sort((a, b) => (b.course.done / b.course.total) - (a.course.done / a.course.total));
  for (const { course, file } of trackerFiles.slice(0, 2)) {
    const pct = Math.round((100 * course.done) / course.total);
    steps.push({
      key: `tracker-${course._id}-${file.fileIndex}`, kind: 'Syllabus tracker',
      title: `Finish ${file.next.name}`,
      text: `${course.name}${course.files.length > 1 ? ` · ${file.name}` : ''}: ${file.next.left} of ${file.next.total} points left. Tick them as you read.`,
      action: 'Tick what you read', go: () => openTracker(course._id, file.fileIndex),
      aside: <ProgressRing value={course.done} max={course.total} big={`${pct}%`} small="of the course" label={`${pct}% of ${course.name} ticked`} />
    });
  }
  if (courses) {
    steps.push({ key: 'courses', kind: 'My courses', title: 'Download your notes', text: `${plural(courses, 'course')} ready in My courses.`, action: 'Open my courses', go: () => setActiveTab('student') });
  }
  if (interviewOpen) {
    steps.push({ key: 'interview', kind: 'Interview', title: 'Prepare for your interview', text: 'Predicted questions from your DAF, real interview questions, and timed answers with feedback.', action: 'Open Abhivyakti', go: openInterview });
  }
  if (!courses && !ownedSubjects) {
    steps.push({ key: 'buy', kind: 'Buy & Plans', title: 'Pick your first course', text: abhyasOpen ? `PDF notes for Prelims and Mains, and ${PRODUCTS.practice.name} subjects from ₹500.` : 'PDF notes for Prelims, Mains and the interview.', action: 'See Buy & Plans', go: () => setActiveTab('purchase_courses') });
  }

  const hero = steps[0];
  const also = steps.slice(1, 4);

  // ---------- "Everything you have" ----------
  const trackerTotal = (tracker || []).reduce((n, c) => n + c.total, 0);
  const trackerDone = (tracker || []).reduce((n, c) => n + c.done, 0);
  const parts = [
    { key: 'courses', name: 'My courses', what: 'PDF notes to download', status: courses ? plural(courses, 'course') : 'None yet', tone: courses ? 'ok' : 'plain', open: () => setActiveTab('student') },
    { key: 'tracker', name: 'Syllabus tracker', what: 'Tick off each topic as you study it', status: trackerTotal ? `${Math.round((100 * trackerDone) / trackerTotal)}% done` : tracker ? 'Comes with a course' : null, tone: trackerTotal ? 'ok' : 'plain', open: () => setActiveTab('progress') },
    { key: 'abhyas', name: PRODUCTS.practice.name, what: 'Practise past questions, topic by topic', status: !abhyasOpen ? 'Coming soon' : ownedSubjects ? plural(ownedSubjects, 'subject') : 'Free questions in every subtopic', tone: abhyasOpen && ownedSubjects ? 'ok' : 'plain', open: openPractice },
    { key: 'kasauti', name: PRODUCTS.tests.name, what: '100-question tests timed like the real exam', status: kasautiOpen ? null : 'Coming soon', tone: 'plain', open: () => setActiveTab(PRODUCTS.tests.tab) },
    ...(interviewOpen ? [{ key: 'interview', name: 'Abhivyakti', what: 'Interview prep · opens in a new tab', status: null, open: openInterview }] : []),
    { key: 'buy', name: 'Buy & Plans', what: abhyasOpen ? `Add a course or an ${PRODUCTS.practice.name} subject` : 'Add a course', status: null, open: () => setActiveTab('purchase_courses') }
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-7 py-8 md:py-10 flex flex-col gap-7">
      <PageIntro kicker={`${today} · ${greeting()}${firstName ? `, ${firstName}` : ''}`} title="What to do today" />

      {!loaded ? <NextStep loading /> : hero && (
        <NextStep
          title={hero.title}
          text={hero.text}
          primary={<StepButton onClick={hero.go} disabled={busy}>{busy ? 'Starting…' : hero.action}</StepButton>}
          secondary={also.length > 0 && <StepButton quiet onClick={() => document.getElementById('today-also')?.scrollIntoView({ behavior: 'smooth' })}>Do something else</StepButton>}
          aside={hero.aside}
        />
      )}

      {loaded && also.length > 0 && (
        <section id="today-also" className="scroll-mt-24">
          <SectionLabel>Also waiting for you</SectionLabel>
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
            {also.map((s) => <WaitingCard key={s.key} kind={s.kind} title={s.title} text={s.text} action={s.action} onClick={s.go} />)}
          </div>
        </section>
      )}

      <section>
        <SectionLabel>Everything you have</SectionLabel>
        <div className="bg-surface border border-border-default rounded-2xl overflow-hidden">
          {parts.map((p) => <PartRow key={p.key} name={p.name} what={p.what} status={p.status} tone={p.tone} onOpen={p.open} />)}
        </div>
      </section>
    </div>
  );
}

export default function TodayPage(props) {
  return <ToastProvider><Today {...props} /></ToastProvider>;
}
