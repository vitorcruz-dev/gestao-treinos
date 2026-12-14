import React, { useState, useMemo } from 'react';
import { TrainingPlan, MatchdayPlan } from './types';

interface ScoutDashboardProps {
  onNavigate: (tab: any) => void;
  isAdmin: boolean;
  trainingPlans: TrainingPlan[];
  matchdayPlans: MatchdayPlan[];
  onUpdateTraining: (id: string, date: string, theme: string) => Promise<void>;
  onDeleteTraining: (id: string) => Promise<void>;
  onUpdateMatchday: (id: string, date: string, opponent: string) => Promise<void>;
  onDeleteMatchday: (id: string) => Promise<void>;
}

interface ScoutBalloonEvent {
  id: string;
  kind: 'training' | 'match';
  isoDate: string;
  label: string;
}

interface CalendarSlot {
  isoKey: string;
  dayNum: number;
  inActiveMonth: boolean;
}

const WEEK_HEADERS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function formatLocalIso(y: number, m: number, d: number): string {
  const dt = new Date(y, m, d);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function buildScoutCalendarSlots(focusYear: number, focusMonth: number): CalendarSlot[] {
  const slots: CalendarSlot[] = [];
  const mondayOffset = (new Date(focusYear, focusMonth, 1).getDay() + 6) % 7;
  const monthLength = new Date(focusYear, focusMonth + 1, 0).getDate();
  const prevLength = new Date(focusYear, focusMonth, 0).getDate();

  for (let lead = mondayOffset - 1; lead >= 0; lead--) {
    const d = prevLength - lead;
    slots.push({
      isoKey: formatLocalIso(focusYear, focusMonth - 1, d),
      dayNum: d,
      inActiveMonth: false,
    });
  }

  for (let d = 1; d <= monthLength; d++) {
    slots.push({
      isoKey: formatLocalIso(focusYear, focusMonth, d),
      dayNum: d,
      inActiveMonth: true,
    });
  }

  let nextDay = 1;
  while (slots.length % 7 !== 0) {
    slots.push({
      isoKey: formatLocalIso(focusYear, focusMonth + 1, nextDay),
      dayNum: nextDay,
      inActiveMonth: false,
    });
    nextDay++;
  }

  return slots;
}

export default function Dashboard({
  onNavigate,
  isAdmin,
  trainingPlans,
  matchdayPlans,
  onUpdateTraining,
  onDeleteTraining,
  onUpdateMatchday,
  onDeleteMatchday,
}: ScoutDashboardProps) {
  const now = new Date();
  const todayIso = formatLocalIso(now.getFullYear(), now.getMonth(), now.getDate());

  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());

  const [editTarget, setEditTarget] = useState<ScoutBalloonEvent null |>(null);
  const [draftDate, setDraftDate] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ScoutBalloonEvent null |>(null);
  const [busy, setBusy] = useState(false);

  const activeTeam = JSON.parse(localStorage.getItem('scoutpro_active_team') || '{}');

  const monthTitle = useMemo(() => {
    const raw = new Date(cursorYear, cursorMonth, 1).toLocaleDateString('pt-PT', {
      month: 'long',
      year: 'numeric',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [cursorYear, cursorMonth]);

  const calendarSlots = useMemo(
    () => buildScoutCalendarSlots(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const eventsByDay = useMemo(() => {
    const map: Record<string, ScoutBalloonEvent[]> = {};

    trainingPlans.forEach((t) => {
      const key = t.date;
      if (!map[key]) map[key] = [];
      map[key].push({
        id: String(t.id),
        kind: 'training',
        isoDate: t.date,
        label: t.theme || 'Treino',
      });
    });

    matchdayPlans.forEach((m) => {
      const key = m.date;
      if (!map[key]) map[key] = [];
      map[key].push({
        id: String(m.id),
        kind: 'match',
        isoDate: m.date,
        label: m.opponent || 'Adversário',
      });
    });

    return map;
  }, [trainingPlans, matchdayPlans]);

  const shiftMonth = (delta: number) => {
    const shifted = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(shifted.getFullYear());
    setCursorMonth(shifted.getMonth());
  };

  const jumpToCurrentMonth = () => {
    const current = new Date();
    setCursorYear(current.getFullYear());
    setCursorMonth(current.getMonth());
  };

  const startEdit = (ev: ScoutBalloonEvent) => {
    setEditTarget(ev);
    setDraftDate(ev.isoDate);
    setDraftLabel(ev.label);
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    if (editTarget.kind === 'training') {
      await onUpdateTraining(editTarget.id, draftDate, draftLabel);
    } else {
      await onUpdateMatchday(editTarget.id, draftDate, draftLabel);
    }
    setBusy(false);
    setEditTarget(null);
  };

  const submitDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    if (deleteTarget.kind === 'training') {
      await onDeleteTraining(deleteTarget.id);
    } else {
      await onDeleteMatchday(deleteTarget.id);
    }
    setBusy(false);
    setDeleteTarget(null);
  };

  return (
    <div className="p-2 md:p-6 max-w-7xl mx-auto space-y-6">
      {/* Topo e Atalhos */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-5">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
            {activeTeam.club} • {activeTeam.name} ({activeTeam.year})
          </span>
          <h2 className="text-2xl font-bold text-white tracking-tight mt-0.5">
            Calendário da Equipa
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('wellness')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors"
          >
            ❤️‍🩹 Estado do Plantel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('training_plan')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600/15 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/30 transition-colors"
          >
            + Novo Treino
          </button>
          <button
            type="button"
            onClick={() => onNavigate('matchday')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-400 hover:bg-amber-500 hover:text-white border border-amber-500/30 transition-colors"
          >
            + Novo Jogo
          </button>
        </div>
      </div>

      {/* Cartão do Calendário Mensal */}
      <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-4 md:p-6 shadow-xl">
        {/* Controlo de Mês */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-white">{monthTitle}</h3>
            <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-400 ml-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Treino
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Jogo
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-bold transition-colors"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={jumpToCurrentMonth}
              className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-semibold transition-colors"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-bold transition-colors"
            >
              ▶
            </button>
          </div>
        </div>

        {/* Grelha Mensal Responsiva */}
        <div className="overflow-x-auto custom-scrollbar pb-2">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-7 gap-2 mb-2">
              {WEEK_HEADERS.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 py-1.5"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {calendarSlots.map((slot) => {
                const dayEvents = eventsByDay[slot.isoKey] || [];
                const isToday = slot.isoKey === todayIso;

                return (
                  <div
                    key={slot.isoKey}
                    className={`min-h-[115px] rounded-xl p-2 border flex flex-col gap-1.5 transition-colors ${
                      slot.inActiveMonth
                        ? 'bg-[#0f1523] border-slate-800/90'
                        : 'bg-[#0b101b]/60 border-slate-800/40 opacity-45'
                    } ${isToday ? 'ring-1 ring-blue-500 border-blue-500/60' : ''}`}
                  >
                    <div className="flex justify-between items-center">
                      <span
                        className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday ? 'bg-blue-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        {slot.dayNum}
                      </span>
                    </div>

                    {/* Balões de Treinos e Jogos */}
                    <div className="flex flex-col gap-1.5 mt-0.5">
                      {dayEvents.map((ev) => {
                        const isMatch = ev.kind === 'match';
                        return (
                          <div
                            key={`${ev.kind}-${ev.id}`}
                            onClick={() => onNavigate(isMatch ? 'matchday' : 'training_plan')}
                            className={`group rounded-lg px-2 py-1.5 border text-[11px] font-semibold cursor-pointer flex items-center justify-between gap-1 transition-all ${
                              isMatch
                                ? 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'
                                : 'bg-blue-600/15 border-blue-500/35 text-blue-200 hover:bg-blue-600/25'
                            }`}
                          >
                            <span className="truncate leading-tight">
                              {isMatch ? `🏟️ vs ${ev.label}` : `⚽ ${ev.label}`}
                            </span>

                            {isAdmin && (
                              <span className="flex items-center gap-1 shrink-0 ml-1">
                                <button
                                  type="button"
                                  title="Editar"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startEdit(ev);
                                  }}
                                  className="w-5 h-5 rounded bg-slate-900/70 hover:bg-blue-600 text-[10px] flex items-center justify-center transition-colors"
                                >
                                  ✏️
                                </button>
                                <button
                                  type="button"
                                  title="Eliminar"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget(ev);
                                  }}
                                  className="w-5 h-5 rounded bg-slate-900/70 hover:bg-red-600 text-[10px] flex items-center justify-center transition-colors"
                                >
                                  🗑️
                                </button>
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Interno: Editar Balão */}
      {editTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-1">
              ✏️ Editar {editTarget.kind === 'match' ? 'Jogo' : 'Treino'}
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              Atualize os dados do evento selecionado no calendário.
            </p>

            <form onSubmit={submitEdit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Data *
                </label>
                <input
                  required
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full bg-[#0f1523] border border-slate-700 rounded-lg p-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  {editTarget.kind === 'match' ? 'Adversário *' : 'Tema do Treino *'}
                </label>
                <input
                  required
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  className="w-full bg-[#0f1523] border border-slate-700 rounded-lg p-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors disabled:opacity-50"
                >
                  {busy ? 'A guardar...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Interno: Confirmar Eliminação */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">
              🗑️ Eliminar {deleteTarget.kind === 'match' ? 'Jogo' : 'Treino'}
            </h3>
            <p className="text-sm text-slate-400 mb-6">
              Confirma a eliminação de{' '}
              <strong className="text-white">
                {deleteTarget.kind === 'match' ? `vs ${deleteTarget.label}` : deleteTarget.label}
              </strong>{' '}
              ({new Date(deleteTarget.isoDate).toLocaleDateString('pt-PT')})?
            </p>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitDelete}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {busy ? 'A eliminar...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}