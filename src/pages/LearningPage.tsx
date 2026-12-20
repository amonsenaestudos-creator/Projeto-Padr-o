import { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Code2, Plus, Trash2 } from 'lucide-react';
import {
  addLearningSession, addLearningStep, addSkill, createTrack, deleteLearningStep, deleteSkill,
  deleteTrack, listSkills, listTracks, setTrackStatus, toggleLearningStep, TRACK_STATUS_PT, updateSkillLevel,
  type LearningTrack, type Skill, type TrackStatus,
} from '@/services/life';
import { cn, todayISO } from '@/utils/date';
import { ConfirmDialog, PageHeader } from '@/components/ui';

const AREAS = ['Programação', 'Inglês', 'Matemática', 'Design', 'Outro'];
const STATUS: TrackStatus[] = ['planned', 'active', 'done'];

export function LearningPage() {
  const [tracks, setTracks] = useState<LearningTrack[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try { const [t, s] = await Promise.all([listTracks(), listSkills()]); setTracks(t); setSkills(s); }
    catch (err) { setError(err instanceof Error ? err.message : 'Erro ao carregar.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const [title, setTitle] = useState('');
  const [area, setArea] = useState('Programação');
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('Informe o nome da trilha.'); return; }
    setError(null);
    try { await createTrack({ title, area }); setTitle(''); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível criar.'); }
  };

  const [skillName, setSkillName] = useState('');
  const [skillLevel, setSkillLevel] = useState('1');
  const addSkillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim()) { setError('Informe a habilidade.'); return; }
    setError(null);
    try { await addSkill(skillName, Number(skillLevel)); setSkillName(''); setSkillLevel('1'); await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Aprender"
        title="Desenvolvimento"
        description="Trilhas com etapas, horas de estudo registradas e habilidades. O progresso é calculado pelas etapas concluídas — sem estimativa inventada."
      />

      {error && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p>}

      <form onSubmit={(e) => void create(e)} className="card grid gap-2 p-4 sm:grid-cols-[1fr_170px_auto]">
        <input className="input" placeholder="Nova trilha (ex.: Desenvolvimento Web)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Nome da trilha" maxLength={100} />
        <select className="input" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área da trilha">{AREAS.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        <button type="submit" className="btn-primary shrink-0"><Plus className="h-4 w-4" aria-hidden="true" /> Criar trilha</button>
      </form>

      {!loading && tracks.length === 0 && (
        <div className="empty-state">
          <Code2 className="h-5 w-5" aria-hidden="true" />
          <p className="font-medium text-[var(--text)]">Nenhuma trilha ainda</p>
          <p className="max-w-md text-sm text-[var(--text-muted)]">Crie uma trilha e divida em etapas pequenas: HTML e CSS, JavaScript, TypeScript…</p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {tracks.map((t) => <TrackCard key={t.id} track={t} onChanged={reload} onError={setError} />)}
      </div>

      <section className="card p-5">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-semibold">Habilidades</h2>
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">Nível de 1 (iniciante) a 5 (confiante). Sem pressa e sem comparação.</p>
        <form onSubmit={(e) => void addSkillSubmit(e)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_140px_auto]">
          <input className="input" placeholder="Ex.: TypeScript" value={skillName} onChange={(e) => setSkillName(e.target.value)} aria-label="Nome da habilidade" maxLength={80} />
          <select className="input" value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)} aria-label="Nível da habilidade">
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Nível {n}</option>)}
          </select>
          <button type="submit" className="btn-secondary shrink-0">Adicionar</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {skills.length === 0 && <p className="text-sm text-[var(--text-muted)]">Nenhuma habilidade cadastrada.</p>}
          {skills.map((s) => (
            <div key={s.id} className="flex items-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-muted)] py-1.5 pl-3 pr-1.5">
              <span className="text-sm font-medium">{s.name}</span>
              <span className="flex gap-0.5" aria-label={`Nível ${s.level} de 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => void updateSkillLevel(s.id, n).then(reload)} className={cn('h-2.5 w-2.5 rounded-full transition-colors', n <= s.level ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]')} aria-label={`${s.name}: nível ${n}`} title={`Nível ${n}`} />
                ))}
              </span>
              <button className="icon-btn !h-7 !w-7" onClick={() => void deleteSkill(s.id).then(reload)} aria-label={`Excluir habilidade ${s.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function TrackCard({ track, onChanged, onError }: { track: LearningTrack; onChanged: () => Promise<void>; onError: (m: string | null) => void }) {
  const [stepTitle, setStepTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const done = track.steps.filter((s) => s.completed).length;
  const pct = track.steps.length > 0 ? Math.round((done / track.steps.length) * 100) : 0;
  const hours = track.totalMinutes > 0 ? `${Math.floor(track.totalMinutes / 60)}h${track.totalMinutes % 60 ? ` ${track.totalMinutes % 60}min` : ''}` : '0h';

  const addStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepTitle.trim()) return;
    onError(null);
    try { await addLearningStep(track.id, stepTitle); setStepTitle(''); await onChanged(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Erro ao adicionar etapa.'); }
  };
  const logSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const min = Number(minutes.replace(',', '.'));
    if (!Number.isFinite(min) || min <= 0) { onError('Informe os minutos estudados.'); return; }
    onError(null);
    try { await addLearningSession(track.id, min, todayISO()); setMinutes(''); await onChanged(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Erro ao registrar sessão.'); }
  };

  return (
    <article className={cn('card flex flex-col p-5', track.status === 'done' && 'border-[color-mix(in_srgb,var(--ok)_40%,var(--border))]')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--accent)]">{track.area}</p>
          <h2 className="mt-0.5 text-base font-semibold">{track.title}</h2>
        </div>
        <div className="flex items-center gap-0.5">
          <select className="input !min-h-8 !w-auto !px-2 !py-1 text-xs" value={track.status} onChange={(e) => void setTrackStatus(track.id, e.target.value as TrackStatus).then(onChanged)} aria-label={`Status da trilha ${track.title}`}>
            {STATUS.map((s) => <option key={s} value={s}>{TRACK_STATUS_PT[s]}</option>)}
          </select>
          <button className="icon-btn !h-9 !w-9 shrink-0" onClick={() => setConfirmDelete(true)} aria-label={`Excluir trilha ${track.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="progress flex-1 !h-2"><span style={{ width: `${pct}%` }} /></div>
        <span className="text-xs font-medium tabular text-[var(--text-muted)]">{done}/{track.steps.length} • {pct}%</span>
      </div>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> {hours} de estudo registradas</p>

      <div className="mt-3 flex-1 space-y-1.5">
        {track.steps.length === 0 && <p className="rounded-[12px] border border-dashed border-[var(--border)] px-3 py-2.5 text-xs text-[var(--text-muted)]">Sem etapas ainda. Adicione a primeira abaixo (ex.: HTML e CSS).</p>}
        {track.steps.map((s) => (
          <div key={s.id} className="group flex items-center gap-2.5">
            <button
              onClick={() => void toggleLearningStep(s.id).then(onChanged)}
              className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors', s.completed ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] hover:border-[var(--accent)]')}
              aria-label={s.completed ? `Marcar ${s.title} como não concluída` : `Concluir ${s.title}`}
              aria-pressed={s.completed}
            >
              {s.completed && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />}
            </button>
            <span className={cn('min-w-0 flex-1 truncate text-sm', s.completed && 'text-[var(--text-muted)] line-through')}>{s.title}</span>
            <button className="icon-btn !h-7 !w-7 opacity-60 group-hover:opacity-100" onClick={() => void deleteLearningStep(s.id).then(onChanged)} aria-label={`Remover etapa ${s.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-3">
        <form onSubmit={(e) => void addStep(e)} className="flex gap-2">
          <input className="input !min-h-9 flex-1 text-sm" placeholder="Nova etapa (ex.: TypeScript)" value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} aria-label={`Nova etapa em ${track.title}`} maxLength={120} />
          <button type="submit" className="btn-secondary !min-h-9 shrink-0 !px-3" disabled={!stepTitle.trim()} aria-label="Adicionar etapa"><Plus className="h-4 w-4" aria-hidden="true" /></button>
        </form>
        <form onSubmit={(e) => void logSession(e)} className="flex gap-2">
          <input className="input !min-h-9 flex-1 text-sm" inputMode="numeric" placeholder="Minutos estudados hoje" value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label={`Minutos estudados em ${track.title}`} />
          <button type="submit" className="btn-secondary !min-h-9 shrink-0 text-xs" disabled={!minutes.trim()}>Registrar tempo</button>
        </form>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Excluir esta trilha?"
        description={`“${track.title}” e suas ${track.steps.length} etapa(s) serão apagadas. As sessões de estudo registradas também saem do histórico desta trilha.`}
        confirmLabel="Excluir trilha"
        busy={deleting}
        onCancel={() => { if (!deleting) setConfirmDelete(false); }}
        onConfirm={async () => {
          setDeleting(true);
          onError(null);
          try {
            await deleteTrack(track.id);
            setConfirmDelete(false);
            await onChanged();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Não foi possível excluir a trilha.');
          } finally {
            setDeleting(false);
          }
        }}
      />
    </article>
  );
}
