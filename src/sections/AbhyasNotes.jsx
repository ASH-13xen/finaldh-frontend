import { useEffect, useMemo, useState } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';
import Icon from '../components/mcq/Icon';
import { ActionButton, Chip, EmptyState, ErrorBanner } from '../components/mcq/ui';
import { useToast } from '../components/Toast';
import { mcq, errorMessage, formatDate } from '../lib/mcqApi';
import { PRODUCTS } from '../lib/mcqProducts';

// My notes: every short note the student wrote on an Abhyas question, by subject and topic. Edit or delete a
// note here, practise one question again, or practise every noted question of a subject.

const MAX = 300;

function NoteRow({ n, onSaved, onDeleted, onPractise, busy }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(n.text);
  const [saving, setSaving] = useState(false);
  const save = async (value) => {
    setSaving(true);
    try {
      const r = await mcq(`/practice/notes/${n.questionId}`, { method: 'PUT', body: { text: value } });
      if (r.note) { onSaved(r.note.text); setEditing(false); } else onDeleted();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <li className="py-3 flex flex-col gap-2">
      <p className="text-sm text-text-secondary leading-relaxed">{n.question}</p>
      {editing ? (
        <div className="flex flex-col gap-2">
          <textarea value={text} maxLength={MAX} rows={2} onChange={(e) => setText(e.target.value)} className="w-full rounded-xl border border-border-default bg-page px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-brand" aria-label="Edit note" />
          <div className="flex items-center gap-2">
            <ActionButton size="sm" tone="primary" icon="save" disabled={saving} onClick={() => save(text)}>Save</ActionButton>
            <ActionButton size="sm" onClick={() => { setText(n.text); setEditing(false); }}>Cancel</ActionButton>
            <span className="text-[11px] text-text-tertiary ml-auto">{text.length}/{MAX}</span>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2 rounded-xl bg-accent-soft-bg/60 border border-accent-soft-border px-3 py-2">
          <Icon name="notepad" className="w-4 h-4 text-brand mt-0.5 shrink-0" />
          <p className="text-sm font-semibold text-text-primary leading-relaxed flex-1 whitespace-pre-wrap">{n.text}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-tertiary">
        <span>{n.subtopic}{n.sourceLabel ? ` · ${n.sourceLabel}` : ''} · {formatDate(n.updatedAt)}</span>
        {!editing && (
          <span className="flex items-center gap-3 ml-auto">
            <button type="button" disabled={busy} onClick={onPractise} className="font-bold text-brand cursor-pointer disabled:opacity-50">Practise it</button>
            <button type="button" onClick={() => setEditing(true)} className="font-bold text-text-secondary hover:text-text-primary cursor-pointer">Edit</button>
            <button type="button" disabled={saving} onClick={() => save('')} className="font-bold text-status-danger-text cursor-pointer disabled:opacity-50">Delete</button>
          </span>
        )}
      </div>
    </li>
  );
}

export default function AbhyasNotes({ onBack, onStarted }) {
  const toast = useToast();
  const [notes, setNotes] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let cancelled = false;
    mcq('/practice/notes')
      .then((d) => { if (!cancelled) { setNotes(d.notes || []); setError(''); } })
      .catch((err) => { if (!cancelled) setError(errorMessage(err, 'Could not load your notes.')); });
    return () => { cancelled = true; };
  }, [reload]);

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const shown = (notes || []).filter((n) => !f || `${n.text} ${n.question} ${n.topic} ${n.subtopic}`.toLowerCase().includes(f));
    const bySubject = new Map();
    for (const n of shown) {
      if (!bySubject.has(n.subject)) bySubject.set(n.subject, new Map());
      const topics = bySubject.get(n.subject);
      if (!topics.has(n.topic)) topics.set(n.topic, []);
      topics.get(n.topic).push(n);
    }
    return [...bySubject.entries()].map(([subject, topics]) => ({ subject, topics: [...topics.entries()], count: [...topics.values()].reduce((s, l) => s + l.length, 0) }));
  }, [notes, filter]);

  const start = async (key, body) => {
    setBusy(key);
    try {
      const data = await mcq('/practice/start', { method: 'POST', body });
      onStarted(data.attemptId, body.subject);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy('');
    }
  };
  const update = (questionId, patch) => setNotes((list) => (patch ? list.map((n) => (n.questionId === questionId ? { ...n, ...patch } : n)) : list.filter((n) => n.questionId !== questionId)));

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-10 flex flex-col gap-6">
      <button type="button" onClick={onBack} className="self-start flex items-center gap-1.5 text-sm font-bold text-text-secondary hover:text-text-primary cursor-pointer"><Icon name="arrowLeft" className="w-4 h-4" /> {PRODUCTS.practice.name}</button>
      <header>
        <h1 className="text-3xl font-display font-extrabold text-text-primary tracking-tight">My notes</h1>
        <p className="text-base text-text-secondary mt-1">The short notes you wrote on questions while practising: a memory trick, a date, why you got it wrong. Add one from any question with <b>Note</b>.</p>
      </header>

      {error && <ErrorBanner onRetry={() => { setError(''); setReload((k) => k + 1); }}>{error}</ErrorBanner>}
      {!notes && !error && <div className="flex justify-center py-16"><LoadingSpinner text="Loading your notes..." /></div>}

      {notes && notes.length > 0 && (
        <label className="flex items-center gap-2 rounded-xl border border-border-default bg-surface px-3 py-2 focus-within:border-brand">
          <Icon name="search" className="w-4 h-4 text-text-tertiary" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find in my notes" className="flex-1 bg-transparent text-sm text-text-primary focus:outline-none" />
        </label>
      )}

      {notes && notes.length === 0 && (
        <EmptyState icon="notepad" title="No notes yet">While practising, tap <b>Note</b> under a question to write yourself a reminder. It shows up here and next to the question every time it comes back.</EmptyState>
      )}

      {groups.map((g) => (
        <section key={g.subject} className="bg-surface border border-border-default rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <h2 className="text-lg font-display font-extrabold text-text-primary">{g.subject} <Chip>{g.count}</Chip></h2>
            <ActionButton size="sm" tone="primary" icon="play" disabled={!!busy} onClick={() => start(`all-${g.subject}`, { subject: g.subject, which: 'noted', count: 100 })}>
              {busy === `all-${g.subject}` ? 'Starting…' : 'Practise all noted questions'}
            </ActionButton>
          </div>
          {g.topics.map(([topic, list]) => (
            <div key={topic} className="mt-3">
              <p className="text-xs font-extrabold uppercase tracking-wider text-text-tertiary">{topic}</p>
              <ul className="divide-y divide-border-subtle">
                {list.map((n) => (
                  <NoteRow
                    key={n.questionId}
                    n={n}
                    busy={!!busy}
                    onSaved={(text) => update(n.questionId, { text, updatedAt: new Date().toISOString() })}
                    onDeleted={() => update(n.questionId, null)}
                    onPractise={() => start(`q-${n.questionId}`, { subject: n.subject, questionIds: [n.questionId], label: 'From my notes' })}
                  />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
