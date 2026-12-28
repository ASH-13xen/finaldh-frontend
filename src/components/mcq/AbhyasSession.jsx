import Icon from './Icon';
import { ActionButton, Modal } from './ui';

// Pieces of the Abhyas practice screen and its summary (design: canvas idea 1, "Abhyas question + summary"):
// one big question card, big lettered options, one main button that changes with the step
// (Pick an answer -> Check answer -> Next question), and quiet links for everything else.

// Has the student met this question before? (attempt payload `history`)
const HISTORY = {
  new: { label: 'New to you', cls: 'bg-sunken border-border-default text-text-secondary' },
  right: { label: 'You got this right before', cls: 'bg-status-success-bg border-status-success-text/30 text-status-success-text' },
  missed: { label: 'You missed this last time', cls: 'bg-status-warning-bg border-status-warning-text/40 text-status-warning-text' },
  seen: { label: 'Seen before', cls: 'bg-sunken border-border-default text-text-secondary' }
};

export function HistoryChip({ history }) {
  const h = HISTORY[history];
  return h ? <SessionChip className={h.cls}>{h.label}</SessionChip> : null;
}

export function SessionChip({ children, className = 'bg-sunken border-border-default text-text-secondary', icon }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${className}`}>
      {icon && <Icon name={icon} className="w-3.5 h-3.5" />}
      {children}
    </span>
  );
}

// An answer option. The small button on its right strikes the option out (ruled out); picking a struck
// option brings it back. After checking: the right answer turns green, a wrong pick amber.
export function SessionOption({ option, selected, revealed, isCorrectOption, isWrongPick, disabled, struck, onPick, onStrike }) {
  let cls = 'bg-surface border-border-default hover:border-text-tertiary';
  let letter = 'bg-sunken text-text-primary';
  let mark = '';
  let markCls = '';
  if (revealed && isCorrectOption) {
    cls = 'bg-status-success-bg border-status-success-text';
    letter = 'bg-status-success-text text-white';
    mark = 'Correct';
    markCls = 'text-status-success-text';
  } else if (revealed && isWrongPick) {
    cls = 'bg-status-warning-bg border-status-warning-text';
    letter = 'bg-status-warning-text text-white';
    mark = 'Your answer';
    markCls = 'text-status-warning-text';
  } else if (selected) {
    cls = 'bg-accent-soft-bg border-brand';
    letter = 'bg-brand text-text-on-accent';
  } else if (revealed) {
    cls = 'bg-surface border-border-default opacity-70';
  }
  const faded = struck && !selected && !(revealed && isCorrectOption);
  const canStrike = onStrike && !revealed;

  return (
    <div className="relative">
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        disabled={disabled}
        onClick={onPick}
        className={`w-full flex items-center gap-3.5 min-h-14 pl-4 ${canStrike ? 'pr-14' : 'pr-4'} py-2.5 rounded-[14px] border-[1.5px] text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${disabled ? 'cursor-default' : 'cursor-pointer'} ${cls}`}
      >
        <span className={`shrink-0 w-[30px] h-[30px] rounded-full flex items-center justify-center text-sm font-extrabold ${letter}`}>{option.label}</span>
        <span className={`flex-1 text-base font-semibold leading-relaxed text-text-primary ${faded ? 'line-through decoration-2 decoration-text-tertiary opacity-55' : ''}`}>{option.text}</span>
        {mark && <span className={`shrink-0 text-[13px] font-extrabold ${markCls}`}>{mark}</span>}
      </button>
      {canStrike && (
        <button
          type="button"
          onClick={onStrike}
          aria-pressed={!!struck}
          aria-label={struck ? `Bring back option ${option.label}` : `Strike out option ${option.label}`}
          title={struck ? 'Bring this option back' : 'Strike out: rule this option out'}
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer border transition-colors ${struck ? 'bg-text-tertiary/15 border-text-tertiary/40 text-text-primary' : 'border-transparent text-text-tertiary hover:text-text-primary hover:bg-sunken'}`}
        >
          <Icon name={struck ? 'undo' : 'strike'} className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// "Right." / "Not quite." after checking
// revision: an Abhyas session, where wrong answers really do come back tomorrow
export function Verdict({ isCorrect, correctOption, skippedNote, revision = true }) {
  const tone = isCorrect ? 'bg-status-success-bg border-status-success-text/40' : isCorrect === false ? 'bg-status-warning-bg border-status-warning-text/50' : 'bg-sunken border-border-default';
  const title = isCorrect ? `Right. The answer is ${correctOption}.` : isCorrect === false ? `Not quite. The answer is ${correctOption}.` : `The answer is ${correctOption}.`;
  return (
    <div className={`rounded-[14px] border px-5 py-4 ${tone}`} role="status">
      <p className="text-[17px] font-extrabold text-text-primary flex items-center gap-2">
        <Icon name={isCorrect ? 'check' : isCorrect === false ? 'x' : 'info'} className={`w-5 h-5 ${isCorrect ? 'text-status-success-text' : isCorrect === false ? 'text-status-warning-text' : 'text-text-tertiary'}`} strokeWidth={3} />
        {title}
      </p>
      {revision && isCorrect === false && <p className="mt-1 text-sm text-text-secondary">It is saved in your mistakes and comes back tomorrow.</p>}
      {revision && isCorrect == null && skippedNote && <p className="mt-1 text-sm text-text-secondary">{skippedNote}</p>}
    </div>
  );
}

// The small text buttons under the main row
export function QuietButton({ icon, children, onClick, disabled = false, active = false, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active || undefined}
      className={`inline-flex items-center gap-1.5 min-h-10 px-2.5 rounded-lg text-sm font-bold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${active ? 'text-brand bg-accent-soft-bg' : 'text-text-secondary hover:text-brand hover:bg-sunken'}`}
    >
      {icon && <Icon name={icon} filled={active && (icon === 'flag' || icon === 'bookmark')} className="w-4 h-4" />}
      {children}
    </button>
  );
}

const SHORTCUTS = [
  ['A B C D  or  1 2 3 4', 'Pick an option'],
  ['Shift + A B C D', 'Strike an option out (again to bring it back)'],
  ['Enter', 'Check answer, then next question'],
  ['←  →', 'Previous / next question'],
  ['F', 'Bookmark'],
  ['M', 'Mark to come back in this session'],
  ['R', 'Report a problem with the question']
];

// "How this works" for a practice session (the Kasauti help talks about timed papers and attempts)
export function SessionHelp({ onClose, first = false }) {
  return (
    <Modal title="How a practice session works" onClose={onClose} width="max-w-2xl" footer={<ActionButton tone="primary" onClick={onClose}>{first ? 'Start practising' : 'Got it'}</ActionButton>}>
      <div className="space-y-5 pb-4 text-[15px] text-text-secondary leading-relaxed">
        {first && <p className="text-text-primary">Your first session. Here is how it works in 30 seconds. You can open this again any time with the <Icon name="help" className="w-4 h-4 inline -mt-0.5" /> button at the top.</p>}
        <ul className="space-y-2 list-disc pl-5">
          <li><b className="text-text-primary">Pick an answer, then Check answer.</b> You see right away if you were right, with the explanation and how other students answered.</li>
          <li><b className="text-text-primary">Wrong answers come back tomorrow.</b> Right ones come back later and later, so they stick.</li>
          <li><b className="text-text-primary">Skip for now</b> moves on without answering. A skipped question stays new and comes back in a later session.</li>
          <li><b className="text-text-primary">Show the answer</b> reveals it without answering. It counts as a mistake, so it comes back tomorrow.</li>
          <li><b className="text-text-primary">Bookmark</b> keeps a question in your Bookmarks for later. <b className="text-text-primary">Mark</b> is only for this session: a reminder to look again before you finish.</li>
          <li>The <Icon name="strike" className="w-3.5 h-3.5 inline -mt-0.5" /> button on an option strikes it out while you think.</li>
          <li><b className="text-text-primary">Stop and save</b> keeps your place. Pick up from the Abhyas page or Today, any time.</li>
        </ul>
        <section>
          <h3 className="font-extrabold text-text-primary text-base mb-2 flex items-center gap-2"><Icon name="keyboard" className="w-4 h-4" /> Keyboard shortcuts</h3>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            {SHORTCUTS.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <dt><kbd className="px-2 py-0.5 rounded-md bg-sunken border border-border-default text-xs font-mono text-text-primary">{k}</kbd></dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Modal>
  );
}
