import { useState, useEffect, useCallback } from 'react';
import McqSubjectsLanding from './McqSubjectsLanding';
import McqTestList from './McqTestList';
import McqStartSheet from './McqStartSheet';
import McqTestRunner from './McqTestRunner';
import McqAnalyzer from './McqAnalyzer';
import McqHistory from './McqHistory';
import McqFlagged from './McqFlagged';
import AbhyasHome from './AbhyasHome';
import AbhyasSubject from './AbhyasSubject';
import AbhyasNotes from './AbhyasNotes';
import { ToastProvider, useToast } from '../components/Toast';
import { HelpModal, WelcomeTour } from '../components/mcq/HelpAndTour';
import { hasSeenTour } from '../lib/mcqTour';
import { mcq, errorMessage } from '../lib/mcqApi';

// Owns the subject -> tests -> start -> runner -> results flow as plain local state (there is no router
// in this app). Each screen change is also pushed onto the browser history, so the Back button walks
// back through the MCQ screens instead of jumping out to whatever tab the student came from.
// Attempts are resumable server-side, so losing this state on a refresh never loses work.
// product 'practice' = Abhyas (question bank by topic), 'tests' = Kasauti (test series). Runner, results,
// history and bookmarks are shared by both.
function Flow({ user, product, setActiveTab }) {
  const toast = useToast();
  // Opened from Home's "Resume": go straight to that attempt
  const [view, setView] = useState(() => {
    let resume = null;
    try { resume = sessionStorage.getItem('mcq_resume'); sessionStorage.removeItem('mcq_resume'); } catch { /* storage blocked */ }
    return resume ? { screen: 'runner', attemptId: resume } : { screen: 'home' };
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => product === 'tests' && !hasSeenTour());

  useEffect(() => {
    window.history.replaceState({ ...(window.history.state || {}), mcqView: view }, '');
    const onPop = (e) => { if (e.state?.mcqView) setView(e.state.mcqView); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the first view goes into history
  }, []);

  const go = useCallback((next) => {
    setView(next);
    window.history.pushState({ ...(window.history.state || {}), mcqView: next }, '');
    window.scrollTo({ top: 0 });
  }, []);

  // The navbar's "MCQ Tests" link, clicked while already in this area, brings the student back to the start.
  useEffect(() => {
    const home = () => go({ screen: 'home' });
    window.addEventListener('mcq:home', home);
    return () => window.removeEventListener('mcq:home', home);
  }, [go]);

  // Sessions built from the student's flagged questions / mistakes
  // (Abhyas: a normal Abhyas session of one subject's bookmarks, so answers feed revision like any other)
  const startFlagged = async (subject) => {
    try {
      const data = product === 'practice'
        ? await mcq('/practice/start', { method: 'POST', body: { subject, which: 'bookmarked', count: 100, label: 'Bookmarks' } })
        : await mcq('/practice/flagged', { method: 'POST', body: { subject: subject || undefined } });
      go({ screen: 'runner', attemptId: data.attemptId, subject: view.subject });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const startMistakes = async (attemptId) => {
    try {
      const data = await mcq('/practice/mistakes', { method: 'POST', body: { attemptId } });
      go({ screen: 'runner', attemptId: data.attemptId, subject: view.subject });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const backToTests = () => {
    if (product === 'practice') return go(view.subject ? { screen: 'subject', subject: view.subject } : { screen: 'home' });
    return go(view.subject ? { screen: 'testList', subject: view.subject } : { screen: 'home' });
  };
  const toRunner = (attemptId, subject) => go({ screen: 'runner', attemptId, subject: subject ?? view.subject });

  let body;
  switch (view.screen) {
    case 'testList':
      body = (
        <McqTestList
          subject={view.subject}
          user={user}
          onBack={() => go({ screen: 'home' })}
          onStart={(test, mode) => go({ screen: 'start', subject: view.subject, test, mode })}
          onResume={(attemptId) => go({ screen: 'runner', attemptId, subject: view.subject })}
          onReview={(attemptId) => go({ screen: 'analyzer', attemptId, subject: view.subject })}
          onOpenFlagged={() => go({ screen: 'flagged', subject: view.subject })}
          onHelp={() => setHelpOpen(true)}
        />
      );
      break;
    case 'start':
      body = (
        <McqStartSheet
          test={view.test}
          initialMode={view.mode}
          onBack={() => go({ screen: 'testList', subject: view.subject })}
          onStarted={(attemptId) => go({ screen: 'runner', attemptId, subject: view.subject })}
        />
      );
      break;
    case 'runner':
      body = (
        <McqTestRunner
          key={view.attemptId}
          attemptId={view.attemptId}
          onExit={backToTests}
          onSubmitted={(attemptId) => go({ screen: 'analyzer', attemptId, subject: view.subject })}
          onStartSession={(attemptId) => toRunner(attemptId)}
        />
      );
      break;
    case 'analyzer':
      body = (
        <McqAnalyzer
          key={view.attemptId}
          attemptId={view.attemptId}
          onBack={backToTests}
          onViewHistory={() => go({ screen: 'history', subject: view.subject })}
          onPracticeMistakes={startMistakes}
          onOpenFlagged={() => go({ screen: 'flagged', subject: view.subject })}
          onStartSession={(attemptId) => toRunner(attemptId)}
        />
      );
      break;
    case 'history':
      body = (
        <McqHistory
          product={product}
          onBack={backToTests}
          onViewAttempt={(attemptId) => go({ screen: 'analyzer', attemptId, subject: view.subject })}
        />
      );
      break;
    case 'flagged':
      body = (
        <McqFlagged
          product={product}
          onBack={backToTests}
          onPractice={startFlagged}
        />
      );
      break;
    case 'notes':
      body = (
        <AbhyasNotes
          onBack={() => go({ screen: 'home' })}
          onStarted={(attemptId, subject) => toRunner(attemptId, subject)}
        />
      );
      break;
    case 'subject':
      body = (
        <AbhyasSubject
          subject={view.subject}
          user={user}
          initialTopic={view.topic}
          onBack={() => go({ screen: 'home' })}
          onStarted={(attemptId) => toRunner(attemptId, view.subject)}
          onReview={(attemptId) => go({ screen: 'analyzer', attemptId, subject: view.subject })}
        />
      );
      break;
    default:
      body = product === 'practice' ? (
        <AbhyasHome
          user={user}
          onOpenSubject={(subject, topic) => go({ screen: 'subject', subject, topic })}
          onStarted={(attemptId, subject) => toRunner(attemptId, subject)}
          onResume={(attemptId) => toRunner(attemptId)}
          onReview={(attemptId) => go({ screen: 'analyzer', attemptId })}
          onOpenFlagged={() => go({ screen: 'flagged' })}
          onOpenHistory={() => go({ screen: 'history' })}
          onOpenNotes={() => go({ screen: 'notes' })}
          onSwitchProduct={setActiveTab}
        />
      ) : (
        <McqSubjectsLanding
          isAdmin={user?.isAdmin}
          onOpenSubject={(subject) => go({ screen: 'testList', subject })}
          onResume={(attemptId) => go({ screen: 'runner', attemptId })}
          onOpenFlagged={() => go({ screen: 'flagged' })}
          onOpenHistory={() => go({ screen: 'history' })}
          onHelp={() => setHelpOpen(true)}
          onTour={() => setTourOpen(true)}
          onSwitchProduct={setActiveTab}
        />
      );
  }

  return (
    <>
      {body}
      {tourOpen && <WelcomeTour onClose={() => setTourOpen(false)} />}
      {helpOpen && (
        <HelpModal
          onClose={() => setHelpOpen(false)}
          onReplayTour={() => { setHelpOpen(false); setTourOpen(true); }}
        />
      )}
    </>
  );
}

export default function McqFlow({ user, product = 'tests', setActiveTab }) {
  return (
    <ToastProvider>
      <Flow user={user} product={product} setActiveTab={setActiveTab} />
    </ToastProvider>
  );
}
