import { useState } from 'react';
import type { ContentStatus, Lesson, MissionDef, Term, TrackId } from '../types';
import { MISSIONS, SOURCES, completeness, englishTracks, getCms, lessonStatus, resetCms, updateCms, useCms } from '../content';
import { LESSON_TEMPLATE, validateLesson, validateMission } from '../content/validate';
import { Btn, Chip, Empty, PageHead, Tabs } from '../components/ui';
import { fmtDateTime, t as tr, tMaybe } from '../i18n/core';
import { tierName } from '../i18n/names';

const TAB_IDS = ['overview', 'lessons', 'glossary', 'missions', 'sources', 'history'] as const;
type Tab = (typeof TAB_IDS)[number];
const FLOW: ContentStatus[] = ['draft', 'review', 'approved', 'published'];
const label = (s: ContentStatus) => tr(`admin.status.${s}`);
// The CMS edits the authored (English) content, so a translation is never saved into the curriculum data.
const authoredMissions = (): MissionDef[] => MISSIONS.map((m) => getCms().missions[m.id] ?? m);
// Revision history stores English action names; known ones are translated when shown.
const STATUS_TEXT: Record<string, ContentStatus> = { Draft: 'draft', 'Technical Review': 'review', Approved: 'approved', Published: 'published' };
function historyText(text: string): string {
  const st = /^Status → (.+)$/.exec(text);
  if (st && STATUS_TEXT[st[1]]) return tr('admin.history.status', { status: label(STATUS_TEXT[st[1]]) });
  return tMaybe(`admin.history.actions.${text}`) ?? text;
}
/** English status names, stored in the revision history (data) and translated only when shown. */
const STATUS_EN: Record<ContentStatus, string> = { draft: 'Draft', review: 'Technical Review', approved: 'Approved', published: 'Published' };
const TONE: Record<ContentStatus, 'default' | 'warn' | 'navy' | 'ok'> = { draft: 'default', review: 'warn', approved: 'navy', published: 'ok' };

function JsonEditor({ title, initial, validate, onSave, onCancel }: { title: string; initial: unknown; validate: (v: unknown) => string[]; onSave: (v: unknown) => void; onCancel: () => void }) {
  const [text, setText] = useState(() => JSON.stringify(initial, null, 2));
  const [errors, setErrors] = useState<string[]>([]);
  const save = () => {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch (err) { setErrors([tr('admin.editor.invalidJson', { error: (err as Error).message })]); return; }
    const problems = validate(parsed);
    setErrors(problems);
    if (!problems.length) onSave(parsed);
  };
  return (
    <div className="card">
      <div className="card-head"><h3>{title}</h3><Btn small kind="ghost" onClick={onCancel}>{tr('common.cancel')}</Btn></div>
      <label className="field"><span>{tr('admin.editor.field')}</span>
        <textarea className="code-area" rows={22} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {errors.length > 0 && <div className="feedback bad" role="alert"><strong>{tr('admin.editor.fix')}</strong><ul>{errors.slice(0, 12).map((e) => <li key={e}>{e}</li>)}</ul></div>}
      <div className="row gap"><Btn kind="accent" onClick={save}>{tr('admin.editor.save')}</Btn></div>
    </div>
  );
}

export function Admin() {
  const cms = useCms();
  const [tab, setTab] = useState<Tab>('overview');
  const [edit, setEdit] = useState<{ kind: 'lesson'; lesson: Lesson; add?: { trackId: TrackId; moduleId: string } } | { kind: 'mission'; mission: MissionDef } | null>(null);
  const [msg, setMsg] = useState('');
  const [target, setTarget] = useState('physics|phys-fluids');
  const [newId, setNewId] = useState('');
  const [term, setTerm] = useState({ term: '', cat: 'Custom', def: '', tech: '', example: '', context: '' });
  const tracks = englishTracks();

  const setStatus = (id: string, status: ContentStatus) => { updateCms((c) => { c.status[id] = status; }, `Status → ${STATUS_EN[status]}`, id); setMsg(tr('admin.statusNow', { id, status: label(status) })); };

  if (edit?.kind === 'lesson') {
    return <JsonEditor title={tr(edit.add ? 'admin.editor.newLesson' : 'admin.editor.editLesson', { id: edit.lesson.id })} initial={edit.lesson} validate={(v) => { const e = validateLesson(v); if (edit.add && tracks.some((t) => t.modules.some((m) => m.lessons.some((l) => !l.planned && l.id === (v as Lesson)?.id)))) e.push(tr('admin.editor.lessonExists')); if (!edit.add && (v as Lesson)?.id !== edit.lesson.id) e.push(tr('admin.editor.idFixed')); return e; }}
      onCancel={() => setEdit(null)}
      onSave={(v) => {
        const l = v as Lesson;
        // A lesson that fills in an "In development" placeholder stays in the placeholder's own module.
        const fillsPlaceholder = tracks.some((t) => t.modules.some((m) => m.lessons.some((x) => x.id === l.id)));
        updateCms((c) => { c.lessons[l.id] = l; c.status[l.id] = 'draft'; if (edit.add && !fillsPlaceholder) c.added.push({ ...edit.add, lessonId: l.id }); }, edit.add ? 'Lesson created' : 'Lesson edited', l.id, 'Returned to Draft for technical review');
        setEdit(null); setTab('lessons'); setMsg(tr('admin.editor.savedDraft', { title: l.title }));
      }} />;
  }
  if (edit?.kind === 'mission') {
    return <JsonEditor title={tr('admin.editor.configure', { id: edit.mission.id })} initial={edit.mission} validate={(v) => { const e = validateMission(v); if ((v as MissionDef)?.id !== edit.mission.id) e.push(tr('admin.editor.missionIdFixed')); return e; }}
      onCancel={() => setEdit(null)}
      onSave={(v) => { const m = v as MissionDef; updateCms((c) => { c.missions[m.id] = m; }, 'Mission configured', m.id); setEdit(null); setMsg(tr('admin.editor.missionSaved', { title: m.title })); }} />;
  }

  const rows = tracks.flatMap((t) => t.modules.flatMap((m) => m.lessons.filter((l) => !l.planned).map((l) => ({ t, m, l: l as Lesson }))));
  const unique = [...new Map(rows.map((r) => [r.l.id, r])).values()];

  return (
    <div className="stack">
      <PageHead title={tr('admin.title')} sub={tr('admin.sub')} back="profile" />
      <div className="note"><div><p>{tr('admin.note')}</p><p className="small">{tr('admin.noteMissing')}</p></div></div>
      {msg && <p className="feedback ok" role="status">{msg}</p>}
      <Tabs tabs={TAB_IDS.map((id) => [id, tr(`admin.tabs.${id}`)] as const)} value={tab} onChange={(t) => { setTab(t); setMsg(''); }} />

      {tab === 'overview' && (
        <div className="stack">
          <div className="card">
            <h3>{tr('admin.overview.completeness')}</h3>
            <div className="table-scroll"><table className="table"><thead><tr><th scope="col">{tr('admin.overview.pathway')}</th><th scope="col">{tr('admin.overview.full')}</th><th scope="col">{tr('admin.overview.published')}</th><th scope="col">{tr('admin.overview.planned')}</th></tr></thead>
              <tbody>{completeness().map((c) => <tr key={c.track}><th scope="row">{c.track}</th><td>{c.complete}</td><td>{c.published}</td><td>{c.planned}</td></tr>)}</tbody></table></div>
            <p className="small muted">{tr('admin.overview.plannedNote')}</p>
          </div>
          <div className="card">
            <h3>{tr('admin.overview.policy')}</h3>
            <p>{tr('admin.overview.workflowLabel')} <strong>{tr('admin.overview.workflow')}</strong>. {tr('admin.overview.workflowNote')}</p>
            <p>{tr('admin.overview.aiNote')}</p>
            <Btn kind="danger" onClick={() => { if (window.confirm(tr('admin.overview.confirmRestore'))) { resetCms(); setMsg(tr('admin.overview.restored')); } }}>{tr('admin.overview.restore')}</Btn>
          </div>
        </div>
      )}

      {tab === 'lessons' && (
        <div className="stack">
          <div className="card">
            <h3>{tr('admin.lessons.add')}</h3>
            <div className="form-grid">
              <label className="field"><span>{tr('admin.lessons.module')}</span><select value={target} onChange={(e) => setTarget(e.target.value)}>{tracks.flatMap((t) => t.modules.map((m) => <option key={`${t.id}|${m.id}`} value={`${t.id}|${m.id}`}>{t.short} — {m.title}</option>))}</select></label>
              <label className="field"><span>{tr('admin.lessons.newId')}</span><input value={newId} onChange={(e) => setNewId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} placeholder="track-topic" /* i18n-ignore: id pattern */ /></label>
            </div>
            <Btn kind="accent" icon="plus" disabled={newId.length < 3} onClick={() => { const [trackId, moduleId] = target.split('|'); setEdit({ kind: 'lesson', lesson: LESSON_TEMPLATE(newId), add: { trackId: trackId as TrackId, moduleId } }); }}>{tr('admin.lessons.create')}</Btn>
          </div>
          <div className="card">
            <h3>{tr('admin.lessons.list', { n: unique.length })}</h3>
            <div className="table-scroll"><table className="table"><thead><tr><th scope="col">{tr('admin.lessons.lesson')}</th><th scope="col">{tr('admin.lessons.pathway')}</th><th scope="col">{tr('admin.lessons.questions')}</th><th scope="col">{tr('admin.lessons.status')}</th><th scope="col">{tr('admin.lessons.actions')}</th></tr></thead>
              <tbody>{unique.map(({ t, l }) => {
                const st = lessonStatus(l.id); const i = FLOW.indexOf(st);
                return (
                  <tr key={l.id}>
                    <th scope="row">{l.title}<div className="small muted">{l.id}{cms.lessons[l.id] ? tr('admin.lessons.editedLocally') : ''}</div></th>
                    <td>{t.short}</td><td>{l.practice.length + l.assessment.length}</td>
                    <td><Chip tone={TONE[st]}>{label(st)}</Chip></td>
                    <td><div className="row gap wrap">
                      {i < FLOW.length - 1 && <Btn small kind="soft" onClick={() => setStatus(l.id, FLOW[i + 1])}>{i === 2 ? tr('admin.lessons.publish') : tr('admin.lessons.moveTo', { status: label(FLOW[i + 1]) })}</Btn>}
                      {st === 'published' && <Btn small kind="ghost" onClick={() => setStatus(l.id, 'approved')}>{tr('admin.lessons.unpublish')}</Btn>}
                      {i > 0 && st !== 'published' && <Btn small kind="ghost" onClick={() => setStatus(l.id, FLOW[i - 1])}>{tr('admin.lessons.sendBack')}</Btn>} {/* i18n-ignore: comparison operators, not text */}
                      <Btn small kind="ghost" onClick={() => setEdit({ kind: 'lesson', lesson: l })}>{tr('admin.lessons.edit')}</Btn>
                    </div></td>
                  </tr>
                );
              })}</tbody></table></div>
          </div>
        </div>
      )}

      {tab === 'glossary' && (
        <div className="stack">
          <form className="card" onSubmit={(e) => {
            e.preventDefault();
            if (!term.term.trim() || !term.def.trim()) { setMsg(tr('admin.glossary.required')); return; }
            const t: Term = { id: `custom-${term.term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`, ...term, tech: term.tech || term.def, example: term.example || '—', context: term.context || '—', related: [] };
            updateCms((c) => { c.terms.push(t); }, 'Glossary term added', t.term);
            setTerm({ term: '', cat: 'Custom', def: '', tech: '', example: '', context: '' }); setMsg(tr('admin.glossary.added', { term: t.term }));
          }}>
            <h3>{tr('admin.glossary.add')}</h3>
            <div className="form-grid">
              <label className="field"><span>{tr('admin.glossary.term')}</span><input value={term.term} onChange={(e) => setTerm({ ...term, term: e.target.value })} required /></label>
              <label className="field"><span>{tr('admin.glossary.category')}</span><input value={term.cat} onChange={(e) => setTerm({ ...term, cat: e.target.value })} /></label>
              <label className="field wide"><span>{tr('admin.glossary.def')}</span><input value={term.def} onChange={(e) => setTerm({ ...term, def: e.target.value })} required /></label>
              <label className="field wide"><span>{tr('admin.glossary.tech')}</span><input value={term.tech} onChange={(e) => setTerm({ ...term, tech: e.target.value })} /></label>
              <label className="field"><span>{tr('admin.glossary.example')}</span><input value={term.example} onChange={(e) => setTerm({ ...term, example: e.target.value })} /></label>
              <label className="field"><span>{tr('admin.glossary.context')}</span><input value={term.context} onChange={(e) => setTerm({ ...term, context: e.target.value })} /></label>
            </div>
            <button type="submit" className="btn btn-accent">{tr('admin.glossary.addButton')}</button>
          </form>
          <div className="card">
            <h3>{tr('admin.glossary.custom', { n: cms.terms.length })}</h3>
            {cms.terms.length === 0 ? <Empty>{tr('admin.glossary.empty')}</Empty> : <ul className="schedule">{cms.terms.map((t) => <li key={t.id}><span><strong>{t.term}</strong> — {t.def}</span><Btn small kind="ghost" onClick={() => updateCms((c) => { c.terms = c.terms.filter((x) => x.id !== t.id); }, 'Glossary term removed', t.term)}>{tr('admin.glossary.remove')}</Btn></li>)}</ul>}
          </div>
        </div>
      )}

      {tab === 'missions' && (
        <div className="card">
          <h3>{tr('admin.missions.title', { n: MISSIONS.length })}</h3>
          <p className="small muted">{tr('admin.missions.note')}</p>
          <div className="table-scroll"><table className="table"><thead><tr><th scope="col">{tr('admin.missions.mission')}</th><th scope="col">{tr('admin.missions.tier')}</th><th scope="col">{tr('admin.missions.lesson')}</th><th scope="col">{tr('admin.missions.env')}</th><th scope="col" /></tr></thead>
            <tbody>{authoredMissions().map((m) => <tr key={m.id}><th scope="row">{m.title}<div className="small muted">{m.id}{getCms().missions[m.id] ? tr('admin.lessons.editedLocally') : ''}</div></th><td>{tierName(m.tier)}</td><td>{m.lessonId ?? tr('admin.missions.free')}</td><td>{m.env}</td><td><Btn small kind="ghost" onClick={() => setEdit({ kind: 'mission', mission: m })}>{tr('admin.missions.configure')}</Btn></td></tr>)}</tbody></table></div>
        </div>
      )}

      {tab === 'sources' && (
        <div className="card">
          <h3>{tr('admin.sources.title', { n: SOURCES.length })}</h3>
          <p className="small muted">{tr('admin.sources.note')}</p>
          <div className="table-scroll"><table className="table"><thead><tr><th scope="col">{tr('admin.sources.source')}</th><th scope="col">{tr('admin.sources.org')}</th><th scope="col">{tr('admin.sources.jurisdiction')}</th><th scope="col">{tr('admin.sources.licence')}</th><th scope="col">{tr('admin.sources.verification')}</th></tr></thead>
            <tbody>{SOURCES.map((s) => <tr key={s.id}><th scope="row">{s.title}<div className="small muted">{s.date}</div></th><td>{s.org}<div className="small muted">{s.ref} · <a href={s.url} target="_blank" rel="noreferrer">{tr('admin.sources.site')}</a></div></td><td>{s.jurisdiction}</td><td>{s.licence}</td><td>{s.verified ? <Chip tone="ok">{tr('admin.sources.verified', { date: s.verified })}</Chip> : <Chip tone="warn">{tr('admin.sources.unverified')}</Chip>}</td></tr>)}</tbody></table></div>
        </div>
      )}

      {tab === 'history' && (
        <div className="card">
          <h3>{tr('admin.history.title')}</h3>
          {cms.history.length === 0 ? <Empty>{tr('admin.history.empty')}</Empty> : <ul className="schedule">{cms.history.map((h, i) => <li key={i}><span><strong>{historyText(h.action)}</strong> — {h.target}{h.note ? ` (${historyText(h.note)})` : ''}</span><span className="small muted">{fmtDateTime(h.at)}</span></li>)}</ul>}
        </div>
      )}
    </div>
  );
}
