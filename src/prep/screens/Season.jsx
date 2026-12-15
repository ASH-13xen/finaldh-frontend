// "2026 Interviews": this season's interviews in a section of their own. Board by board: how each board is
// questioning this season (focus, style, how tough candidates found it, the numbers) and every interview with
// it - only the date, the mood and the questions in order. Then the season's questions as a bank of their own.
// Before the DAF is verified (and for visitors) the analysis shows in full and the interviews and questions are
// a preview, like the question bank. New interviews come in through the server (GET /season).
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/mcq/Icon';
import Button from '../components/Button';
import BankCard from '../components/BankCard';
import DeepDive from '../components/DeepDive';
import { Chip } from '../components/badges';
import { PreviewEnd } from '../components/Gate';
import { BoardAvatar } from '../components/Boards';
import { LiveDot } from '../components/Shell';
import SpeakButton from '../components/SpeakButton';
import { MOOD_STYLE } from '../lib/boards';
import { useT, fmt, LATEST_YEAR } from '../lib/i18n';
import { usePrep } from '../lib/context';
import { useDafCheck } from '../lib/useDafCheck';
import { prefersReducedMotion } from '../lib/motion';
import { iv } from '../../lib/interviewApi';

// Lenient / balanced / tough, and a candidate's cordial / neutral / tough, in the boards' mood colours.
const LEVEL_STYLE = { lenient: MOOD_STYLE.cordial, balanced: MOOD_STYLE.mixed, tough: MOOD_STYLE.tough };
const MOOD_OF = { cordial: MOOD_STYLE.cordial, neutral: MOOD_STYLE.mixed, tough: MOOD_STYLE.tough };
const MOOD_BAR = { cordial: 'var(--prep-chart-pos)', neutral: 'var(--prep-chart-mid)', tough: 'var(--prep-chart-neg)' };

const ymd = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const shortDate = (iso, opts = { day: 'numeric', month: 'short' }) => ymd(iso)?.toLocaleDateString(undefined, opts) || '';
const smooth = () => (prefersReducedMotion() ? 'auto' : 'smooth');

function Pill({ style, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full text-xs font-semibold px-2.5 py-1 whitespace-nowrap ${className}`} style={{ color: style.color, background: style.bg }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: style.color }} aria-hidden="true" />
      {children}
    </span>
  );
}

function LevelPill({ level }) {
  const { t } = useT();
  if (!LEVEL_STYLE[level]) return null;
  return <Pill style={LEVEL_STYLE[level]}>{t(`live.level.${level}`)}</Pill>;
}

function Stat({ value, label }) {
  return (
    <div className="prep-card px-5 py-5 md:px-6 md:py-6">
      <p className="prep-num font-display text-3xl md:text-4xl font-semibold tracking-tight text-text-primary">{value}</p>
      <p className="mt-1.5 text-sm text-text-tertiary">{label}</p>
    </div>
  );
}

// One board in the "at a glance" grid.
function BoardTile({ b, active, onPick }) {
  const { t } = useT();
  return (
    <button type="button" onClick={onPick} aria-pressed={active}
      className={`prep-focus prep-card prep-card-hover text-left p-5 flex flex-col gap-4 cursor-pointer transition-shadow ${active ? 'ring-2 ring-brand' : ''}`}>
      <span className="flex items-center gap-4">
        <BoardAvatar b={b} />
        <span className="min-w-0">
          <span className="block font-display text-xl font-semibold tracking-tight text-text-primary leading-tight">{b.name || t('live.noBoard')}</span>
          <span className="block mt-1 text-sm text-text-tertiary">{b.interviews === 1 ? t('live.interview1') : t('live.interviews', { n: fmt(b.interviews) })}</span>
        </span>
      </span>
      {b.analysis?.level && <LevelPill level={b.analysis.level} />}
      {b.analysis?.focus?.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {b.analysis.focus.slice(0, 3).map((f) => <span key={f} className="rounded-full border border-border-default px-2.5 py-0.5 text-xs font-semibold text-text-secondary">{f}</span>)}
        </span>
      )}
    </button>
  );
}

function Bars({ items }) {
  const max = Math.max(1, ...items.map((x) => x.pct));
  return (
    <div className="space-y-2.5">
      {items.map((x) => (
        <div key={x.topic} className="grid grid-cols-[10.5rem_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="text-text-secondary truncate" title={x.label}>{x.label}</span>
          <span className="h-2.5 rounded-full bg-sunken overflow-hidden"><span className="block h-full rounded-full bg-brand/80" style={{ width: `${(x.pct / max) * 100}%` }} /></span>
          <span className="prep-num text-right text-text-tertiary">{x.pct}%</span>
        </div>
      ))}
    </div>
  );
}

function MoodBar({ mood, interviews }) {
  const { t } = useT();
  const n = (mood.cordial || 0) + (mood.neutral || 0) + (mood.tough || 0);
  if (!n) return <p className="text-sm text-text-tertiary">{t('live.moodNone')}</p>;
  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden bg-sunken" role="img" aria-label={['cordial', 'neutral', 'tough'].map((k) => `${t(`live.mood.${k}`)} ${mood[k]}`).join(', ')}>
        {['cordial', 'neutral', 'tough'].map((k) => (mood[k] ? <span key={k} style={{ width: `${(mood[k] / n) * 100}%`, background: MOOD_BAR[k] }} /> : null))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {['cordial', 'neutral', 'tough'].map((k) => (
          <span key={k} className="inline-flex items-center gap-2 text-text-secondary">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: MOOD_BAR[k] }} aria-hidden="true" />
            {t(`live.mood.${k}`)} <span className="prep-num font-semibold text-text-primary">{mood[k] || 0}</span>
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-text-tertiary">{t('live.moodOf', { n, total: interviews })}</p>
    </div>
  );
}

// One interview: the date, how the candidate found the board, and the questions, grouped by who asked them.
function InterviewCard({ i, index, defaultOpen, preview, onLocked }) {
  const { t } = useT();
  const [open, setOpen] = useState(defaultOpen);
  const groups = useMemo(() => {
    const out = [];
    for (const q of i.questions) {
      const last = out[out.length - 1];
      if (last && last.asker === q.asker) last.qs.push(q);
      else out.push({ asker: q.asker, qs: [q] });
    }
    return out;
  }, [i.questions]);
  const date = i.date ? shortDate(i.date, { weekday: 'short', day: 'numeric', month: 'short' }) : t('live.dateUnknown');
  const more = Math.max(0, (i.total || i.questions.length) - i.questions.length);
  // n counts every question (keys, read-aloud ids); main counts only the main questions, so follow-ups don't
  // leave gaps in the numbering.
  let n = 0;
  let main = 0;
  return (
    <article className="prep-card overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="prep-focus w-full flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 md:px-6 text-left cursor-pointer hover:bg-sunken/60">
        <span className="font-display text-lg md:text-xl font-semibold tracking-tight text-text-primary">{t('live.interviewN', { n: index })}</span>
        <span className="text-sm text-text-secondary">{date}{i.session ? ` · ${t(`live.session.${i.session}`)}` : ''}</span>
        {MOOD_OF[i.mood] && <Pill style={MOOD_OF[i.mood]}>{t(`live.mood.${i.mood}`)}</Pill>}
        <span className="ml-auto flex items-center gap-2 text-sm text-text-tertiary">
          {t('live.questionsN', { n: fmt(i.total || i.questions.length) })}
          <Icon name="chevronDown" className={`w-5 h-5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="border-t border-border-subtle px-5 py-5 md:px-6 md:py-6 space-y-6">
          {groups.map((g, gi) => (
            <section key={gi}>
              <p className="prep-eyebrow text-brand mb-3">{t(`live.asker.${g.asker}`) || g.asker}</p>
              <ol className="space-y-2.5">
                {g.qs.map((q) => {
                  n += 1;
                  if (!q.followUp) main += 1;
                  return (
                    <li key={n} className={`flex items-start gap-3 ${q.followUp ? 'pl-6 md:pl-8' : ''}`}>
                      <span className="prep-num shrink-0 w-6 text-right text-sm text-text-tertiary pt-0.5">{q.followUp ? '↳' : `${main}.`}</span>
                      <span className="flex-1 text-[15px] md:text-base leading-relaxed text-text-primary">{q.text}</span>
                      <span className="shrink-0"><SpeakButton text={q.text} id={`live:${i.id}:${n}`} /></span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {preview && more > 0 && (
            <button type="button" onClick={onLocked} className="prep-focus w-full flex items-center justify-center gap-2 rounded-2xl border border-dashed border-border-default px-4 py-4 text-sm font-semibold text-text-secondary hover:text-text-primary cursor-pointer">
              <Icon name="lock" className="w-4 h-4" />{t('live.lock.questions', { n: fmt(more) })}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function BoardDetail({ b, preview, onLocked, innerRef }) {
  const { t } = useT();
  const a = b.analysis;
  const moreInterviews = Math.max(0, b.interviews - b.transcripts.length);
  return (
    <section ref={innerRef} className="scroll-mt-24">
      <div className="prep-card p-6 md:p-10">
        <div className="flex flex-col md:flex-row md:items-center gap-5 md:gap-7">
          <BoardAvatar b={b} size="xl" />
          <div className="min-w-0 flex-1">
            <p className="prep-eyebrow text-brand">{t('live.read')}</p>
            <h2 className="mt-2 font-display text-3xl md:text-5xl font-semibold tracking-tight text-text-primary">{b.name || t('live.noBoard')}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-text-secondary">
              <span>{b.interviews === 1 ? t('live.interview1') : t('live.interviews', { n: fmt(b.interviews) })}</span>
              {a?.level && <LevelPill level={a.level} />}
            </div>
          </div>
        </div>

        {a?.summary && <p className="mt-8 text-lg md:text-xl leading-relaxed text-text-primary max-w-4xl">{a.summary}</p>}
        {b.interviews <= 2 && a && <p className="mt-3 text-sm text-text-tertiary">{t(b.interviews === 1 ? 'live.fewNote' : 'live.fewNoteN', { n: b.interviews })}</p>}

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {a?.focus?.length > 0 && (
            <div>
              <p className="prep-eyebrow text-text-tertiary mb-3">{t('live.focus')}</p>
              <div className="flex flex-wrap gap-2">
                {a.focus.map((f) => <span key={f} className="rounded-full bg-accent-soft-bg px-3 py-1.5 text-sm font-semibold text-brand">{f}</span>)}
              </div>
            </div>
          )}
          {a?.style?.length > 0 && (
            <div>
              <p className="prep-eyebrow text-text-tertiary mb-3">{t('live.style')}</p>
              <ul className="space-y-2">
                {a.style.map((s) => <li key={s} className="flex items-start gap-2.5 text-text-secondary"><Icon name="check" className="w-4 h-4 mt-1 shrink-0 text-brand" />{s}</li>)}
              </ul>
            </div>
          )}
          <div>
            <p className="prep-eyebrow text-text-tertiary mb-3">{t('live.levelTitle')}</p>
            {a?.levelWhy && <p className="text-text-secondary leading-relaxed mb-4">{a.levelWhy}</p>}
            <MoodBar mood={b.mood} interviews={b.interviews} />
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-8">
          <div className="grid grid-cols-2 gap-3">
            {[['avgQuestions', 'live.num.avg', (v) => fmt(v)], ['dafPct', 'live.num.daf', (v) => `${v}%`], ['currentPct', 'live.num.current', (v) => `${v}%`], ['followUpPct', 'live.num.followUp', (v) => `${v}%`]]
              .filter(([k]) => b[k] !== null && b[k] !== undefined)
              .map(([k, label, f]) => (
                <div key={k} className="rounded-2xl bg-sunken px-4 py-4">
                  <p className="prep-num font-display text-2xl md:text-3xl font-semibold text-text-primary">{f(b[k])}</p>
                  <p className="mt-1 text-xs md:text-sm text-text-tertiary">{t(label)}</p>
                </div>
              ))}
          </div>
          {b.topics?.length > 0 && (
            <div>
              <p className="prep-eyebrow text-text-tertiary mb-4">{t('live.topics')}</p>
              <Bars items={b.topics} />
            </div>
          )}
        </div>
        {a && <p className="mt-8 text-xs text-text-tertiary">{t('live.readNote')}</p>}
      </div>

      <div className="mt-10">
        <h3 className="font-display text-2xl md:text-3xl font-semibold tracking-tight">{t('live.boardInterviews')}</h3>
        <p className="mt-1 text-text-tertiary">{t('live.boardInterviewsSub')}</p>
        <div className="mt-5 space-y-3">
          {b.transcripts.map((i, k) => <InterviewCard key={i.id} i={i} index={b.interviews - k} defaultOpen={k === 0} preview={preview} onLocked={onLocked} />)}
          {preview && moreInterviews > 0 && (
            <button type="button" onClick={onLocked} className="prep-focus w-full flex items-center justify-center gap-2 rounded-2xl border border-dashed border-border-default px-4 py-5 text-sm font-semibold text-text-secondary hover:text-text-primary cursor-pointer">
              <Icon name="lock" className="w-4 h-4" />{t('live.lock.interviews', { n: fmt(moreInterviews) })}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const BANK_PAGE = 30;

function SeasonBank({ d, preview, onLocked, onOpen }) {
  const { t } = useT();
  const [q, setQ] = useState('');
  const [board, setBoard] = useState('');
  const [shown, setShown] = useState(BANK_PAGE);
  const search = (v) => { setQ(v); setShown(BANK_PAGE); };
  const pickBoard = (v) => { setBoard(v); setShown(BANK_PAGE); };
  const items = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return d.bank.filter((f) => (!board || f.seasonBoards.includes(board)) && words.every((w) => f.text.toLowerCase().includes(w)));
  }, [d.bank, q, board]);
  const boards = d.boards.filter((b) => b.name);
  return (
    <div>
      <div className="flex flex-col gap-4">
        <label className="relative block max-w-2xl">
          <Icon name="search" className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-text-tertiary" />
          <input value={q} onChange={(e) => search(e.target.value)} onFocus={preview ? onLocked : undefined} readOnly={preview}
            placeholder={t('live.bank.search')} aria-label={t('live.bank.search')}
            className="prep-focus w-full h-14 rounded-full border border-border-default bg-surface pl-14 pr-5 text-base text-text-primary placeholder:text-text-tertiary" />
        </label>
        <div className="-mx-4 px-4 md:mx-0 md:px-0 flex gap-2 overflow-x-auto pb-1">
          <Chip active={!board} onClick={() => pickBoard('')}>{t('live.bank.all')}</Chip>
          {boards.map((b) => <Chip key={b.name} active={board === b.name} onClick={preview ? onLocked : () => pickBoard(board === b.name ? '' : b.name)}>{b.name}</Chip>)}
        </div>
        <p className="text-sm text-text-tertiary">{t('live.bank.count', { n: fmt(preview ? d.bankTotal : items.length) })}</p>
      </div>
      <div className="mt-5 space-y-3">
        {items.slice(0, shown).map((f) => (
          <BankCard key={f.id} f={f} onOpen={onOpen} extra={(
            <span className="text-xs font-semibold text-brand">
              {t('live.bank.askedBy', { boards: f.seasonBoards.join(', ') || '—' })}{f.season >= 2 ? ` · ${t('live.bank.times', { n: f.season })}` : ''}
            </span>
          )} />
        ))}
        {!items.length && <p className="py-10 text-center text-text-tertiary">{t('live.bank.none', { year: d.year })}</p>}
        {items.length > shown && (
          <div className="pt-4 flex justify-center">
            <Button tone="ghost" size="lg" onClick={() => setShown((n) => n + BANK_PAGE)}>{t('bank.more')}</Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Season() {
  const { go, guest, signIn } = usePrep();
  const check = useDafCheck();
  const { t } = useT();
  const [d, setD] = useState(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState('boards');
  const [board, setBoard] = useState('');
  const [familyId, setFamilyId] = useState(null);
  const detail = useRef(null);
  const gate = useRef(null);

  useEffect(() => {
    let cancelled = false;
    iv('/season').then((x) => { if (!cancelled) { setD(x); setBoard(x?.boards?.[0]?.name ?? ''); } }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, []);

  const year = d?.year || LATEST_YEAR;
  const preview = !!d?.preview;
  const gateKind = guest ? 'guest' : check.status === 'pending' ? 'pending' : check.status === 'rejected' ? 'rejected' : 'none';
  const toGate = () => requestAnimationFrame(() => gate.current?.scrollIntoView({ behavior: smooth(), block: 'center' }));
  const pick = (name) => {
    setBoard(name);
    requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: smooth(), block: 'start' }));
  };
  const current = d?.boards?.find((b) => b.name === board) || d?.boards?.[0];
  const range = d?.from && d?.to ? (d.from === d.to ? shortDate(d.from) : `${shortDate(d.from)} – ${shortDate(d.to)}`) : '—';

  return (
    <div>
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 pt-10 md:pt-16 pb-8 md:pb-10">
        <p className="prep-eyebrow text-brand mb-4 md:mb-5 flex items-center gap-2.5"><LiveDot />{t('live.eyebrow', { year })}</p>
        <h1 className="font-display font-semibold tracking-[-0.03em] text-text-primary text-5xl sm:text-6xl md:text-7xl lg:text-8xl leading-[0.95]">
          <span className="italic text-brand">{year}</span> {t('live.titleRest')}
        </h1>
        {d?.year && <p className="mt-6 md:mt-8 text-lg md:text-xl text-text-secondary leading-relaxed max-w-3xl">{t('live.sub', { n: fmt(d.interviews) })}</p>}
        {d?.year && (
          <div className="mt-8 md:mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            <Stat value={fmt(d.interviews)} label={t('live.stat.interviews')} />
            <Stat value={fmt(d.boardCount)} label={t('live.stat.boards')} />
            <Stat value={fmt(d.questions)} label={t('live.stat.questions')} />
            <Stat value={range} label={d.updatedAt ? `${t('live.stat.dates')} · ${t('live.stat.updated', { date: new Date(d.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })}` : t('live.stat.dates')} />
          </div>
        )}
      </section>

      {!d && !error && (
        <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 md:grid-cols-3 gap-4" aria-hidden="true">
          {[0, 1, 2].map((k) => <div key={k} className="h-44 rounded-3xl bg-sunken animate-pulse" />)}
        </div>
      )}
      {error && <p className="max-w-7xl mx-auto px-4 md:px-8 text-text-secondary">{t('common.error')}</p>}
      {d && !d.year && <p className="max-w-7xl mx-auto px-4 md:px-8 py-10 text-lg text-text-secondary">{t('live.empty')}</p>}

      {d?.year && (
        <>
          <div className="sticky top-16 z-30 bg-page/85 backdrop-blur-xl supports-[backdrop-filter]:bg-page/70 border-b border-border-subtle">
            <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex gap-2">
              <Chip active={tab === 'boards'} onClick={() => setTab('boards')}>{t('live.tab.boards')}</Chip>
              <Chip active={tab === 'bank'} onClick={() => setTab('bank')} count={fmt(d.bankTotal)}>{t('live.tab.bank', { year })}</Chip>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-4 md:px-8 pt-10 pb-16">
            {tab === 'boards' ? (
              <>
                <h2 className="font-display text-3xl md:text-5xl font-semibold tracking-tight">{t('live.glance')}</h2>
                <p className="mt-2 text-text-tertiary">{t('live.glanceSub')}</p>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {d.boards.map((b) => <BoardTile key={b.name || '-'} b={b} active={current?.name === b.name} onPick={() => pick(b.name)} />)}
                </div>
                {current && <div className="mt-12"><BoardDetail key={current.name} b={current} preview={preview} onLocked={toGate} innerRef={detail} /></div>}
              </>
            ) : (
              <SeasonBank d={d} preview={preview} onLocked={toGate} onOpen={setFamilyId} />
            )}

            {preview && (
              <div className="mt-8">
                <PreviewEnd innerRef={gate} title={t(`live.preview.${gateKind}.title`, { year })} body={t(`live.preview.${gateKind}.body`, { n: fmt(d.questions) })}>
                  {gateKind === 'guest' && <Button tone="primary" size="lg" iconRight="arrowRight" onClick={signIn}>{t('acct.signIn')}</Button>}
                  {(gateKind === 'none' || gateKind === 'rejected') && <Button tone="primary" size="lg" icon="upload" onClick={() => go({ screen: 'daf' })}>{t(gateKind === 'rejected' ? 'dv.uploadAgain' : 'dv.upload')}</Button>}
                </PreviewEnd>
              </div>
            )}
          </div>
        </>
      )}
      {familyId && <DeepDive familyId={familyId} onClose={() => setFamilyId(null)} />}
    </div>
  );
}
