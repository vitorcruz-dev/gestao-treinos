import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';
import { Team, Player, PlayerWellness } from './types';

interface AthletePortalProps {
  onExit: () => void;
}

interface AthleteDaySession {
  id: string;
  type: 'training' | 'match';
  isoDate: string;
}

interface AthleteMonthCell {
  isoDate: string;
  dayNumber: number;
  isCurrentMonth: boolean;
}

const WEEKDAY_LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const SLEEP_OPTIONS = [
  { value: 1, emoji: '😫', label: 'Péssimo' },
  { value: 2, emoji: '😕', label: 'Mal' },
  { value: 3, emoji: '😐', label: 'Normal' },
  { value: 4, emoji: '🙂', label: 'Bem' },
  { value: 5, emoji: '😴', label: 'Excelente' },
];

const FEELING_OPTIONS = [
  { value: 1, emoji: '🪫', label: 'Esgotado' },
  { value: 2, emoji: '😮‍💨', label: 'Cansado' },
  { value: 3, emoji: '😐', label: 'Normal' },
  { value: 4, emoji: '💪', label: 'Bem' },
  { value: 5, emoji: '🔥', label: 'No Topo' },
];

const PAIN_ZONES = [
  'Posterior da Coxa',
  'Quadríceps',
  'Adutor / Virilha',
  'Gémeos',
  'Joelho',
  'Tornozelo / Pé',
  'Costas / Lombar',
  'Ombro / Braço',
  'Outro',
];

function toIsoDateString(year: number, month: number, day: number): string {
  const dt = new Date(year, month, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadablePtDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });
}

function createAthleteMonthGrid(year: number, month: number): AthleteMonthCell[] {
  const cells: AthleteMonthCell[] = [];
  const firstWeekdayMondayBase = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInActiveMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  for (let i = firstWeekdayMondayBase - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    cells.push({
      isoDate: toIsoDateString(year, month - 1, dayNum),
      dayNumber: dayNum,
      isCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInActiveMonth; d++) {
    cells.push({
      isoDate: toIsoDateString(year, month, d),
      dayNumber: d,
      isCurrentMonth: true,
    });
  }

  let trailingDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({
      isoDate: toIsoDateString(year, month + 1, trailingDay),
      dayNumber: trailingDay,
      isCurrentMonth: false,
    });
    trailingDay++;
  }

  return cells;
}

export default function AthletePortal({ onExit }: AthletePortalProps) {
  const today = new Date();
  const todayIso = toIsoDateString(today.getFullYear(), today.getMonth(), today.getDate());

  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [sessions, setSessions] = useState<AthleteDaySession[]>([]);
  const [wellnessList, setWellnessList] = useState<PlayerWellness[]>([]);
  const [loading, setLoading] = useState(true);

  // Navegação do Calendário Mensal
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  // Estado do Modal de Check-in
  const [activeSession, setActiveSession] = useState<AthleteDaySession | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number>(4);
  const [currentFeeling, setCurrentFeeling] = useState<number>(4);
  const [hasPain, setHasPain] = useState<boolean>(false);
  const [painLocation, setPainLocation] = useState<string>('');
  const [painDetails, setPainDetails] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // 1. Carregar Equipas
  useEffect(() => {
    const loadTeams = async () => {
      setLoading(true);
      const { data } = await supabase.from('teams').select('*').order('year', { ascending: false });
      if (data && data.length > 0) {
        const mapped: Team[] = data.map((row: any) => ({
          id: row.id,
          year: row.year,
          club: row.club,
          name: row.name,
        }));
        setTeams(mapped);
        setSelectedTeamId(mapped[0].id);
      }
      setLoading(false);
    };
    loadTeams();
  }, []);

  // 2. Carregar Atletas da equipa
  useEffect(() => {
    if (!selectedTeamId) return;
    const loadPlayers = async () => {
      const { data } = await supabase
        .from('players')
        .select('*')
        .eq('team_id', selectedTeamId)
        .order('name', { ascending: true });

      if (data) {
        setPlayers(
          data.map((row: any) => ({
            id: row.id,
            teamId: row.team_id,
            name: row.name,
            age: row.age,
            position: row.position,
            preferredFoot: row.preferred_foot,
            photoUrl: row.photo_url,
          }))
        );
      }
    };
    loadPlayers();
  }, [selectedTeamId]);

  // 3. Carregar apenas Datas de Treinos e Jogos (sem temas táticos) + Respostas do Atleta
  useEffect(() => {
    if (!selectedPlayer) return;
    const loadAthleteCalendar = async () => {
      setLoading(true);
      const [trainingsRes, matchesRes, wellnessRes] = await Promise.all([
        supabase.from('training_plans').select('id, date').eq('team_id', selectedPlayer.teamId),
        supabase.from('matchday_plans').select('id, date').eq('team_id', selectedPlayer.teamId),
        supabase.from('player_wellness').select('*').eq('player_id', selectedPlayer.id),
      ]);

      const allSessions: AthleteDaySession[] = [];

      if (trainingsRes.data) {
        trainingsRes.data.forEach((t: any) => {
          if (!t.date) return;
          allSessions.push({
            id: String(t.id),
            type: 'training',
            isoDate: String(t.date).slice(0, 10),
          });
        });
      }

      if (matchesRes.data) {
        matchesRes.data.forEach((m: any) => {
          if (!m.date) return;
          allSessions.push({
            id: String(m.id),
            type: 'match',
            isoDate: String(m.date).slice(0, 10),
          });
        });
      }

      setSessions(allSessions);

      if (wellnessRes.data) {
        setWellnessList(
          wellnessRes.data.map((w: any) => ({
            id: w.id,
            teamId: w.team_id,
            playerId: w.player_id,
            eventId: String(w.event_id),
            eventType: w.event_type,
            eventDate: w.event_date,
            sleepQuality: w.sleep_quality,
            currentFeeling: w.current_feeling,
            hasPain: w.has_pain,
            painLocation: w.pain_location,
            painDetails: w.pain_details,
          }))
        );
      }
      setLoading(false);
    };
    loadAthleteCalendar();
  }, [selectedPlayer]);

  const monthHeaderLabel = useMemo(() => {
    const raw = new Date(viewYear, viewMonth, 1).toLocaleDateString('pt-PT', {
      month: 'long',
      year: 'numeric',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [viewYear, viewMonth]);

  const monthCells = useMemo(
    () => createAthleteMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const sessionsByDate = useMemo(() => {
    const grouped: Record<string, AthleteDaySession[]> = {};
    sessions.forEach((s) => {
      if (!grouped[s.isoDate]) grouped[s.isoDate] = [];
      grouped[s.isoDate].push(s);
    });
    return grouped;
  }, [sessions]);

  const changeMonth = (offset: number) => {
    const target = new Date(viewYear, viewMonth + offset, 1);
    setViewYear(target.getFullYear());
    setViewMonth(target.getMonth());
  };

  const goToCurrentMonth = () => {
    const current = new Date();
    setViewYear(current.getFullYear());
    setViewMonth(current.getMonth());
  };

  const getWellnessForSession = (session: AthleteDaySession) => {
    return wellnessList.find((w) => w.eventId === session.id && w.eventType === session.type);
  };

  const openCheckin = (session: AthleteDaySession) => {
    const existing = getWellnessForSession(session);
    setActiveSession(session);
    setSleepQuality(existing?.sleepQuality || 4);
    setCurrentFeeling(existing?.currentFeeling || 4);
    setHasPain(existing?.hasPain || false);
    setPainLocation(existing?.painLocation || '');
    setPainDetails(existing?.painDetails || '');
    setErrorNotice(null);
  };

  const handleSaveWellness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer || !activeSession) return;

    setSaving(true);
    setErrorNotice(null);

    const payload = {
      team_id: selectedPlayer.teamId,
      player_id: selectedPlayer.id,
      event_id: activeSession.id,
      event_type: activeSession.type,
      event_date: activeSession.isoDate,
      sleep_quality: sleepQuality,
      current_feeling: currentFeeling,
      has_pain: hasPain,
      pain_location: hasPain ? painLocation : null,
      pain_details: hasPain ? painDetails : null,
    };

    const { data, error } = await supabase
      .from('player_wellness')
      .upsert(payload, { onConflict: 'player_id,event_id,event_type' })
      .select()
      .single();

    setSaving(false);

    if (error) {
      setErrorNotice('Erro ao guardar respostas: ' + error.message);
      return;
    }

    if (data) {
      const saved: PlayerWellness = {
        id: data.id,
        teamId: data.team_id,
        playerId: data.player_id,
        eventId: String(data.event_id),
        eventType: data.event_type,
        eventDate: data.event_date,
        sleepQuality: data.sleep_quality,
        currentFeeling: data.current_feeling,
        hasPain: data.has_pain,
        painLocation: data.pain_location,
        painDetails: data.pain_details,
      };

      setWellnessList((prev) => {
        const exists = prev.some(
          (w) => w.eventId === saved.eventId && w.eventType === saved.eventType
        );
        if (exists) {
          return prev.map((w) =>
            w.eventId === saved.eventId && w.eventType === saved.eventType ? saved : w
          );
        }
        return [saved, ...prev];
      });
      setActiveSession(null);
    }
  };

  // ==========================================
  // ECRÃ 1: IDENTIFICAÇÃO DO ATLETA
  // ==========================================
  if (!selectedPlayer) {
    const filteredPlayers = players.filter((p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <div className="min-h-screen bg-[#090e17] text-slate-200 p-4 md:p-8 flex flex-col items-center">
        <div className="w-full max-w-3xl">
          <div className="flex justify-between items-center mb-8 pb-4 border-b border-slate-800/60">
            <div className="flex items-center gap-3">
              <div className="bg-slate-800/60 w-10 h-10 rounded-xl flex items-center justify-center border border-slate-700/50">
                <span className="text-white font-bold text-sm">
                  SP<span className="text-blue-500">.</span>
                </span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Portal do Atleta</h1>
                <p className="text-xs text-slate-400">
                  Identifica-te para aceder ao teu calendário
                </p>
              </div>
            </div>
            <button
              onClick={onExit}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              ← Voltar ao Login
            </button>
          </div>

          {teams.length > 1 && (
            <div className="mb-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Selecionar Equipa
              </label>
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full bg-[#151c2c] border border-slate-700/80 rounded-xl p-3 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.club} — {t.name} ({t.year})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="mb-6">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Procurar o teu nome..."
              className="w-full bg-[#151c2c] border border-slate-700/80 rounded-xl p-3.5 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {loading ? (
            <div className="text-center py-12 text-slate-400 text-sm">A carregar atletas...</div>
          ) : filteredPlayers.length === 0 ? (
            <div className="bg-[#151c2c] p-10 rounded-2xl border border-slate-800 text-center">
              <p className="text-slate-400 text-sm">Nenhum atleta encontrado nesta equipa.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {filteredPlayers.map((player) => (
                <button
                  key={player.id}
                  onClick={() => setSelectedPlayer(player)}
                  className="bg-[#151c2c] hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/50 p-4 rounded-2xl flex items-center gap-3.5 text-left transition-all group shadow-sm"
                >
                  <div className="w-12 h-12 rounded-full bg-blue-600/20 border border-blue-500/30 overflow-hidden flex items-center justify-center text-blue-400 font-bold text-base shrink-0 group-hover:scale-105 transition-transform">
                    {player.photoUrl ? (
                      <img
                        src={player.photoUrl}
                        alt={player.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      player.name.charAt(0)
                    )}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-sm font-bold text-white truncate">{player.name}</p>
                    <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
                      {player.position}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================
  // ECRÃ 2: CALENDÁRIO MENSAL DO ATLETA
  // ==========================================
  return (
    <div className="min-h-screen bg-[#090e17] text-slate-200 p-3 sm:p-6 md:p-8 flex flex-col items-center">
      <div className="w-full max-w-4xl space-y-5">
        {/* Cabeçalho do Atleta */}
        <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-lg">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-600/20 border-2 border-blue-500/50 overflow-hidden flex items-center justify-center text-blue-400 font-bold text-lg shrink-0">
              {selectedPlayer.photoUrl ? (
                <img
                  src={selectedPlayer.photoUrl}
                  alt={selectedPlayer.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                selectedPlayer.name.charAt(0)
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                Check-in Diário
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-white">{selectedPlayer.name}</h2>
              <p className="text-xs text-slate-400">
                Seleciona o treino ou jogo no calendário abaixo
              </p>
            </div>
          </div>

          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={() => setSelectedPlayer(null)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              Trocar Atleta
            </button>
            <button
              onClick={onExit}
              className="flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white border border-red-500/20 transition-colors"
            >
              Sair
            </button>
          </div>
        </div>

        {/* Calendário Mensal */}
        <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-3 sm:p-6 shadow-xl">
          {/* Barra de Navegação do Mês e Legenda */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
            <div>
              <h3 className="text-lg font-bold text-white">{monthHeaderLabel}</h3>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-400 mt-1">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> Treino
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Jogo
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Respondido
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-bold transition-colors"
              >
                ◀
              </button>
              <button
                type="button"
                onClick={goToCurrentMonth}
                className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-semibold transition-colors"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                className="px-3 py-1.5 rounded-lg bg-[#0f1523] hover:bg-slate-800 border border-slate-700/70 text-slate-300 text-xs font-bold transition-colors"
              >
                ▶
              </button>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-14 text-slate-400 text-sm">
              A carregar calendário...
            </div>
          ) : (
            <div>
              {/* Cabeçalho dos Dias da Semana */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5">
                {WEEKDAY_LABELS.map((dayName) => (
                  <div
                    key={dayName}
                    className="text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 py-1"
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Grelha de Dias */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {monthCells.map((cell) => {
                  const daySessions = sessionsByDate[cell.isoDate] || [];
                  const isToday = cell.isoDate === todayIso;

                  return (
                    <div
                      key={cell.isoDate}
                      className={`min-h-[78px] sm:min-h-[104px] rounded-xl p-1.5 sm:p-2 border flex flex-col gap-1 transition-colors ${
                        cell.isCurrentMonth
                          ? 'bg-[#0f1523] border-slate-800/90'
                          : 'bg-[#0b101b]/50 border-slate-800/40 opacity-40'
                      } ${isToday ? 'ring-1 ring-blue-500 border-blue-500/60' : ''}`}
                    >
                      <span
                        className={`text-[11px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center ${
                          isToday ? 'bg-blue-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      <div className="flex flex-col gap-1 mt-0.5">
                        {daySessions.map((session) => {
                          const answered = Boolean(getWellnessForSession(session));
                          const isMatch = session.type === 'match';
                          const label = isMatch ? 'Jogo' : 'Treino';
                          const icon = answered ? '✓' : isMatch ? '🏟️' : '⚽';

                          let colorStyle =
                            'bg-blue-600/20 border-blue-500/40 text-blue-200 hover:bg-blue-600/35';
                          if (answered) {
                            colorStyle =
                              'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30';
                          } else if (isMatch) {
                            colorStyle =
                              'bg-amber-500/20 border-amber-500/40 text-amber-200 hover:bg-amber-500/35';
                          }

                          return (
                            <button
                              key={`${session.type}-${session.id}`}
                              type="button"
                              onClick={() => openCheckin(session)}
                              className={`w-full rounded-lg px-1 sm:px-2 py-1 sm:py-1.5 border text-[10px] sm:text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1 transition-all active:scale-95 ${colorStyle}`}
                            >
                              <span className="shrink-0">{icon}</span>
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==========================================
          MODAL: QUESTIONÁRIO DE BEM-ESTAR (3 QUESTÕES)
      ========================================== */}
      {activeSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-lg w-full shadow-2xl my-auto">
            <div className="flex justify-between items-start mb-6 pb-4 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                  {formatReadablePtDate(activeSession.isoDate)}
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">
                  {activeSession.type === 'match' ? '🏟️ Jogo' : '⚽ Treino'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveWellness} className="space-y-6">
              {/* QUESTÃO 1: COMO DORMISTE? */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                  1. Como é que dormiste?
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {SLEEP_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSleepQuality(opt.value)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                        sleepQuality === opt.value
                          ? 'bg-blue-600/20 border-blue-500 text-white scale-105'
                          : 'bg-[#0f1523] border-slate-800 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl">{opt.emoji}</span>
                      <span className="text-[10px] font-semibold">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* QUESTÃO 2: COMO TE SENTES AGORA? */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                  2. Como te sentes agora?
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {FEELING_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCurrentFeeling(opt.value)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                        currentFeeling === opt.value
                          ? 'bg-blue-600/20 border-blue-500 text-white scale-105'
                          : 'bg-[#0f1523] border-slate-800 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl">{opt.emoji}</span>
                      <span className="text-[10px] font-semibold">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* QUESTÃO 3: TENS ALGUMA DOR A REPORTAR? */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                  3. Tens alguma dor a reportar?
                </label>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <button
                    type="button"
                    onClick={() => setHasPain(false)}
                    className={`py-3 rounded-xl border text-xs font-bold transition-all ${
                      !hasPain
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                        : 'bg-[#0f1523] border-slate-800 text-slate-400'
                    }`}
                  >
                    ✓ Não, estou a 100%
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasPain(true)}
                    className={`py-3 rounded-xl border text-xs font-bold transition-all ${
                      hasPain
                        ? 'bg-red-500/20 border-red-500 text-red-400'
                        : 'bg-[#0f1523] border-slate-800 text-slate-400'
                    }`}
                  >
                    ⚠️ Sim, tenho dor
                  </button>
                </div>

                {hasPain && (
                  <div className="bg-[#0f1523] p-4 rounded-xl border border-red-500/30 space-y-3">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Onde sentes a dor?
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PAIN_ZONES.map((zone) => (
                        <button
                          key={zone}
                          type="button"
                          onClick={() => setPainLocation(zone)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                            painLocation === zone
                              ? 'bg-red-600 text-white'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {zone}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={painDetails}
                      onChange={(e) => setPainDetails(e.target.value)}
                      rows={2}
                      placeholder="Descreve brevemente a dor ou desconforto..."
                      className="w-full bg-[#151c2c] border border-slate-700 rounded-lg p-2.5 text-xs text-white outline-none focus:ring-1 focus:ring-red-500"
                    />
                  </div>
                )}
              </div>

              {errorNotice && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium p-3 rounded-lg text-center">
                  {errorNotice}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3.5 rounded-xl shadow-md transition-colors text-sm disabled:opacity-50"
              >
                {saving ? 'A guardar...' : 'Guardar Respostas'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}