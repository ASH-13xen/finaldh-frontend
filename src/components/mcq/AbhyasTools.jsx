import { useState } from 'react';
import Icon from './Icon';
import { ActionButton, Chip } from './ui';
import { mcq, errorMessage } from '../../lib/mcqApi';

// The Abhyas helpers under an answered question, in practice and in the result review:
//   Note          - a short note of the student's own, shown every time the question comes back
//   Simpler       - "Explain it simpler": the explanation rewritten in plain words (AI, written once, saved)
//   Similar       - up to 3 questions like this one, to practise straight away
// Each keeps its own state, so render them with key={questionId} (AbhyasHelpers does).

const NOTE_MAX = 300;
const STATUS = { new: { label: 'New', tone: 'neutral' }, right: { label: 'Right before', tone: 'success' }, wrong: { label: 'Wrong before', tone: 'danger' } };

// Give it a key per question: it keeps its own editing state
export function NoteBox({ questionId, note, onSaved, initialEditing = false, onCancel }) {
  const [editing, setEditing] = useState(initialEditing);
  const [text, setText] = useState(note || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (value) => {
    setSaving(true);
    setError('');
    try {
      const r = await mcq(`/practice/notes/${questionId}`, { method: 'PUT', body: { text: value } });
      onSaved?.(r.note?.text || null);
      setEditing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <div className="rounded-xl border border-accent-soft-border bg-accent-soft-bg/50 p-3 flex flex-col gap-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary" htmlFor={`note-${questionId}`}>My note</label>
        <textarea
          id={`note-${questionId}`} autoFocus value={text} maxLength={NOTE_MAX} rows={2}
          onChange={(e) => setText(e.target.value)}
          placeholder="A memory trick, a date, why you got it wrong…"
          className="w-full rounded-lg border border-border-default bg-surface px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-brand"
        />
        {error && <p className="text-xs text-status-danger-text">{error}</p>}
        <div className="flex items-center gap-2">
          <ActionButton size="sm" tone="primary" icon="save" disabled={saving || (!note && !text.trim())} onClick={() => save(text)}>{saving ? 'Saving…' : 'Save note'}</ActionButton>
          <ActionButton size="sm" tone="ghost" onClick={() => { setText(note || ''); setEditing(false); if (!note) onCancel?.(); }}>Cancel</ActionButton>
          {note && <button type="button" disabled={saving} onClick={() => save('')} className="text-xs font-bold text-status-danger-text cursor-pointer ml-1">Delete</button>}
          <span className="text-[11px] text-text-tertiary ml-auto">{text.length}/{NOTE_MAX}</span>
        </div>
      </div>
    );
  }
  if (note) {
    return (
      <div className="rounded-xl border border-accent-soft-border bg-accent-soft-bg/50 px-4 py-3 flex items-start gap-2.5">
        <Icon name="notepad" className="w-4 h-4 text-brand mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-text-tertiary">My note</p>
          <p className="text-sm font-semibold text-text-primary whitespace-pre-wrap leading-relaxed">{note}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-brand cursor-pointer shrink-0">Edit</button>
      </div>
    );
  }
  return null;
}

export function SimplerPanel({ text, onLoaded, questionId }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(!!text);

  const ask = async () => {
    setLoading(true);
    setError('');
    try {
      const r = await mcq(`/practice/questions/${questionId}/explain-simpler`, { method: 'POST' });
      onLoaded?.(r.text);
      setOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (text && open) {
    return (
      <div className="rounded-xl border border-status-info-text/30 bg-status-info-bg px-4 py-3">
        <div className="flex items-center justify-between gap-2 mb-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-status-info-text flex items-center gap-1.5"><Icon name="sparkles" className="w-3.5 h-3.5" /> In simpler words</p>
          <button type="button" onClick={() => setOpen(false)} className="text-xs font-bold text-text-tertiary hover:text-text-primary cursor-pointer">Hide</button>
        </div>
        <p className="text-sm text-text-primary leading-relaxed whitespace-pre-wrap">{text}</p>
        <p className="text-[11px] text-text-tertiary mt-2">Written by AI from the explanation above. If the two ever disagree, go by the explanation above and report the question.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <ActionButton size="sm" tone="soft" icon="sparkles" disabled={loading} onClick={text ? () => setOpen(true) : ask} className="self-start">
        {loading ? 'Writing it in simpler words…' : 'Explain it simpler'}
      </ActionButton>
      {error && <p className="text-xs text-status-danger-text">{error}</p>}
    </div>
  );
}

export function SimilarPanel({ questionId, subject, onStart, leaveNote = 'This session stays saved; resume it any time.' }) {
  const [state, setState] = useState(null); // null | 'loading' | { similar } | { error }
  const [starting, setStarting] = useState(false);

  const load = async () => {
    setState('loading');
    try {
      const r = await mcq(`/practice/questions/${questionId}/similar`);
      setState({ similar: r.similar || [] });
    } catch (err) {
      setState({ error: errorMessage(err) });
    }
  };
  const start = async () => {
    setStarting(true);
    try {
      const r = await mcq('/practice/start', { method: 'POST', body: { subject, questionIds: state.similar.map((s) => s._id), label: 'Similar questions' } });
      onStart?.(r.attemptId);
    } catch (err) {
      setState((s) => ({ ...s, error: errorMessage(err) }));
      setStarting(false);
    }
  };

  if (!state) return <ActionButton size="sm" tone="ghost" icon="layers" onClick={load} className="self-start">Similar questions</ActionButton>;
  if (state === 'loading') return <p className="text-sm text-text-tertiary">Finding similar questions…</p>;
  if (state.error && !state.similar) return <p className="text-sm text-text-tertiary">{state.error}</p>;
  if (!state.similar.length) return <p className="text-sm text-text-tertiary">No close match for this one in the bank.</p>;
  return (
    <div className="rounded-xl border border-border-default bg-sunken/60 p-4 flex flex-col gap-3">
      <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary flex items-center gap-1.5"><Icon name="layers" className="w-3.5 h-3.5" /> Similar questions</p>
      <ul className="flex flex-col gap-2.5">
        {state.similar.map((s) => (
          <li key={s._id} className="text-sm text-text-primary leading-relaxed">
            {s.question}
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-tertiary">
              <Chip tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Chip>{s.subtopic}{s.sourceLabel ? ` · ${s.sourceLabel}` : ''}
            </span>
          </li>
        ))}
      </ul>
      {state.error && <p className="text-xs text-status-danger-text">{state.error}</p>}
      {onStart && (
        <div className="flex flex-wrap items-center gap-3">
          <ActionButton size="sm" tone="primary" icon="play" disabled={starting} onClick={start}>{starting ? 'Starting…' : `Practise ${state.similar.length === 1 ? 'it' : `these ${state.similar.length}`} now`}</ActionButton>
          {leaveNote && <span className="text-xs text-text-tertiary">{leaveNote}</span>}
        </div>
      )}
    </div>
  );
}

// The row of helpers under an answered Abhyas question. Its state belongs to one question: the parent keys it
// by question (or renders one per question).
export function AbhyasHelpers(props) {
  return <Helpers key={String(props.questionId)} {...props} />;
}

function Helpers({ questionId, subject, note, simpler, onNote, onSimpler, onStart, leaveNote }) {
  const [writing, setWriting] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <SimplerPanel questionId={questionId} text={simpler} onLoaded={onSimpler} />
      {note || writing ? (
        <NoteBox
          key={`${questionId}-${note ? 'n' : 'w'}`}
          questionId={questionId} note={note} initialEditing={!note}
          onSaved={(t) => { onNote?.(t); setWriting(false); }}
          onCancel={() => setWriting(false)}
        />
      ) : (
        <ActionButton size="sm" tone="ghost" icon="notepad" onClick={() => setWriting(true)} className="self-start">Add a note</ActionButton>
      )}
      <SimilarPanel questionId={questionId} subject={subject} onStart={onStart} leaveNote={leaveNote} />
    </div>
  );
}
