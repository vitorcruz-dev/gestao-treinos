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
  onBulkCreate: (
    trainings: { date: string; theme: string }[],
    matches: { date: string; opponent: string }[]
  ) => Promise<void>;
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

interface BulkMatchRow {
  isoDate: string;
  opponent: string;
  enabled: boolean;
}

const WEEK_HEADERS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const WEEK_FULL_NAMES = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

function formatLocalIso(y: number, m: number, d: number): string {
  const dt = new Date(y, m, d);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatPtDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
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

// Devolve todas as datas de um mês que calham num determinado dia da semana (0=Seg ... 6=Dom)
function getWeekdayDatesInMonth(year: number, month: number, targetWeekday: number): string[] {
  const dates: string[] = [];
  const totalDays = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= totalDays; d++) {
    const weekdayIdx = (new Date(year, month, d).getDay() + 6) % 7;
    if (weekdayIdx === targetWeekday) {
      dates.push(formatLocalIso(year, month, d));
    }
  }
  return dates;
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
  onBulkCreate,
}: ScoutDashboardProps) {
  const now = new Date();
  const todayIso = formatLocalIso(now.getFullYear(), now.getMonth(), now.getDate());

  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());

  const [editTarget, setEditTarget] = useState<ScoutBalloonEvent | null>(null);
  const [draftDate, setDraftDate] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ScoutBalloonEvent | null>(null);
  const [busy, setBusy] = useState(false);

  // Estados do Gerador do Mês em Bulk
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkTrainingDays, setBulkTrainingDays] = useState<number[]>([1, 3, 4]); // Ter, Qui, Sex
  const [bulkThemes, setBulkThemes] = useState<Record<number, string>>({
    0: 'Recuperação / Técnico',
    1: 'Físico / Técnico-Tático',
    2: 'Organização Tática',
    3: 'Modelo de Jogo',
    4: 'Ativação e Bolas Paradas',
    5: 'Sessão de Treino',
    6: 'Sessão de Treino',
  });
  const [matchPreset, setMatchPreset] = useState<'dom' | 'sab' | 'none'>('dom');
  const [bulkMatches, setBulkMatches] = useState<BulkMatchRow[]>([]);
  const [extraMatchDate, setExtraMatchDate] = useState('');
  const [skipExisting, setSkipExisting] = useState(true);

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

  // ==========================================
  // LÓGICA DE GERAÇÃO DO MÊS EM BULK
  // ==========================================
  const applyMatchPreset = (preset: 'dom' | 'sab' | 'none', year = cursorYear, month = cursorMonth) => {
    setMatchPreset(preset);
    if (preset === 'none') {
      setBulkMatches([]);
      return;
    }
    const targetWeekday = preset === 'dom' ? 6 : 5;
    const dates = getWeekdayDatesInMonth(year, month, targetWeekday);
    setBulkMatches((prev) =>
      dates.map((iso, idx) => ({
        isoDate: iso,
        opponent: prev[idx]?.opponent || '',
        enabled: true,
      }))
    );
  };

  const openBulkGenerator = () => {
    applyMatchPreset('dom', cursorYear, cursorMonth);
    setExtraMatchDate(formatLocalIso(cursorYear, cursorMonth, 1));
    setShowBulkModal(true);
  };

  const toggleBulkTrainingDay = (weekdayIdx: number) => {
    setBulkTrainingDays((prev) =>
      prev.includes(weekdayIdx)
        ? prev.filter((d) => d !== weekdayIdx)
        : [...prev, weekdayIdx].sort((a, b) => a - b)
    );
  };

  const handleAddExtraMatchDate = () => {
    if (!extraMatchDate) return;
    if (bulkMatches.some((m) => m.isoDate === extraMatchDate)) return;
    setBulkMatches((prev) =>
      [...prev, { isoDate: extraMatchDate, opponent: '', enabled: true }].sort((a, b) =>
        a.isoDate.localeCompare(b.isoDate)
      )
    );
  };

  // Cálculo em tempo real dos treinos e jogos que vão ser gerados no mês ativo
  const bulkPreview = useMemo(() => {
    const activeMatchDates = new Set(
      bulkMatches.filter((m) => m.enabled).map((m) => m.isoDate)
    );

    const matchesToCreate = bulkMatches
      .filter((m) => {
        if (!m.enabled) return false;
        if (skipExisting && (eventsByDay[m.isoDate]?.length ?? 0) > 0) return false;
        return true;
      })
      .map((m) => ({
        date: m.isoDate,
        opponent: m.opponent.trim() || 'A definir',
      }));

    const trainingsToCreate: { date: string; theme: string }[] = [];
    const totalDays = new Date(cursorYear, cursorMonth + 1, 0).getDate();

    for (let d = 1; d <= totalDays; d++) {
      const iso = formatLocalIso(cursorYear, cursorMonth, d);
      const weekdayIdx = (new Date(cursorYear, cursorMonth, d).getDay() + 6) % 7;

      if (!bulkTrainingDays.includes(weekdayIdx)) continue;
      // Se há jogo marcado neste dia, não cria treino sobreposto
      if (activeMatchDates.has(iso)) continue;
      if (skipExisting && (eventsByDay[iso]?.length ?? 0) > 0) continue;

      trainingsToCreate.push({
        date: iso,
        theme: (bulkThemes[weekdayIdx] || 'Sessão de Treino').trim() || 'Sessão de Treino',
      });
    }

    return { trainingsToCreate, matchesToCreate };
  }, [bulkMatches, bulkTrainingDays, bulkThemes, cursorYear, cursorMonth, eventsByDay, skipExisting]);

  const handleConfirmBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    const { trainingsToCreate, matchesToCreate } = bulkPreview;
    if (trainingsToCreate.length === 0 && matchesToCreate.length === 0) return;

    setBusy(true);
    await onBulkCreate(trainingsToCreate, matchesToCreate);
    setBusy(false);
    setShowBulkModal(false);
  };

  // ==========================================
  // EDIÇÃO E ELIMINAÇÃO INDIVIDUAL
  // ==========================================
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
            onClick={openBulkGenerator}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-950/40 transition-colors flex items-center gap-1.5"
          >
            ⚡ Planear Mês (Bulk)
          </button>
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

      {/* ==========================================
          MODAL: GERAR MÊS COMPLETO (BULK)
      ========================================== */}
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[#151c2c] border border-slate-700/70 rounded-2xl p-6 max-w-2xl w-full shadow-2xl my-auto max-h-[92vh] overflow-y-auto custom-scrollbar">
            <div className="flex justify-between items-start pb-4 mb-5 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">
                  Planeamento Rápido em Lote
                </span>
                <h3 className="text-xl font-bold text-white mt-0.5">
                  ⚡ Planear Mês — {monthTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmBulk} className="space-y-6">
              {/* 1. DIAS DE TREINO SEMANAIS */}
              <div className="bg-[#0f1523] border border-slate-800 rounded-xl p-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-blue-400 mb-1">
                    1. Padrão Semanal de Treinos
                  </label>
                  <p className="text-[11px] text-slate-400">
                    Selecione os dias da semana em que a equipa treina e ajuste o tema padrão.
                  </p>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {WEEK_HEADERS.map((label, idx) => {
                    const active = bulkTrainingDays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleBulkTrainingDay(idx)}
                        className={`py-2.5 rounded-lg text-xs font-bold border transition-all ${
                          active
                            ? 'bg-blue-600 border-blue-400 text-white shadow-sm'
                            : 'bg-[#151c2c] border-slate-700/70 text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {bulkTrainingDays.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    {bulkTrainingDays.map((dayIdx) => (
                      <div key={dayIdx} className="flex items-center gap-3">
                        <span className="w-28 text-xs font-semibold text-slate-300 shrink-0">
                          {WEEK_FULL_NAMES[dayIdx]}
                        </span>
                        <input
                          type="text"
                          value={bulkThemes[dayIdx] || ''}
                          onChange={(e) =>
                            setBulkThemes((prev) => ({ ...prev, [dayIdx]: e.target.value }))
                          }
                          placeholder="Tema do treino..."
                          className="flex-1 bg-[#151c2c] border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. JOGOS DO MÊS */}
              <div className="bg-[#0f1523] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                      2. Jogos do Mês
                    </label>
                    <p className="text-[11px] text-slate-400">
                      Indique os adversários de cada jornada (vazio grava como &quot;A definir&quot;).
                    </p>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyMatchPreset('dom')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        matchPreset === 'dom'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-[#151c2c] border-slate-700 text-slate-400'
                      }`}
                    >
                      Domingos
                    </button>
                    <button
                      type="button"
                      onClick={() => applyMatchPreset('sab')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        matchPreset === 'sab'
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-[#151c2c] border-slate-700 text-slate-400'
                      }`}
                    >
                      Sábados
                    </button>
                    <button
                      type="button"
                      onClick={() => applyMatchPreset('none')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        matchPreset === 'none'
                          ? 'bg-slate-700 border-slate-500 text-white'
                          : 'bg-[#151c2c] border-slate-700 text-slate-400'
                      }`}
                    >
                      Sem Jogos
                    </button>
                  </div>
                </div>

                {bulkMatches.length > 0 && (
                  <div className="space-y-2">
                    {bulkMatches.map((m, index) => (
                      <div
                        key={m.isoDate}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border ${
                          m.enabled
                            ? 'bg-[#151c2c] border-slate-700/80'
                            : 'bg-[#151c2c]/40 border-slate-800 opacity-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={m.enabled}
                          onChange={(e) =>
                            setBulkMatches((prev) =>
                              prev.map((row, i) =>
                                i === index ? { ...row, enabled: e.target.checked } : row
                              )
                            )
                          }
                          className="accent-amber-500 w-4 h-4 cursor-pointer"
                          title="Ativar / Folga"
                        />
                        <span className="text-xs font-bold text-amber-300 w-24 shrink-0">
                          {formatPtDate(m.isoDate)}
                        </span>
                        <input
                          type="text"
                          disabled={!m.enabled}
                          value={m.opponent}
                          onChange={(e) =>
                            setBulkMatches((prev) =>
                              prev.map((row, i) =>
                                i === index ? { ...row, opponent: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Adversário (ex: SC Braga)..."
                          className="flex-1 bg-[#0f1523] border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Adicionar jogo extra (ex: jornada a meio da semana / Taça) */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                  <input
                    type="date"
                    value={extraMatchDate}
                    onChange={(e) => setExtraMatchDate(e.target.value)}
                    className="bg-[#151c2c] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddExtraMatchDate}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                  >
                    + Jogo Extra
                  </button>
                </div>
              </div>

              {/* 3. OPÇÕES E RESUMO */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-500/10 border border-indigo-500/30 rounded-xl p-4">
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipExisting}
                    onChange={(e) => setSkipExisting(e.target.checked)}
                    className="accent-indigo-500 w-4 h-4"
                  />
                  Ignorar dias que já tenham eventos marcados
                </label>

                <span className="text-xs font-bold text-indigo-300">
                  Resumo: {bulkPreview.trainingsToCreate.length} treino(s) e{' '}
                  {bulkPreview.matchesToCreate.length} jogo(s)
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    (bulkPreview.trainingsToCreate.length === 0 &&
                      bulkPreview.matchesToCreate.length === 0)
                  }
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-lg transition-colors disabled:opacity-40"
                >
                  {busy ? 'A gerar mês...' : `Criar Calendário de ${monthTitle}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
              ({formatPtDate(deleteTarget.isoDate)})?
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