import React, { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { Team, Player, PlayerWellness } from './types';

interface AthletePortalProps {
  onExit: () => void;
}

interface CalendarEvent {
  id: string;
  type: 'training' | 'match';
  date: string;
  title: string;
  subtitle?: string;
}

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

export default function AthletePortal({ onExit }: AthletePortalProps) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [wellnessList, setWellnessList] = useState<PlayerWellness[]>([]);
  const [loading, setLoading] = useState(true);

  // Estado do Modal de Questionário
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number>(3);
  const [currentFeeling, setCurrentFeeling] = useState<number>(3);
  const [hasPain, setHasPain] = useState<boolean>(false);
  const [painLocation, setPainLocation] = useState<string>('');
  const [painDetails, setPainDetails] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // 1. Carregar Equipas ao abrir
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

  // 2. Carregar Atletas da equipa selecionada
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

  // 3. Carregar Calendário (Treinos + Jogos) e Respostas do Atleta
  useEffect(() => {
    if (!selectedPlayer) return;
    const loadAthleteSchedule = async () => {
      setLoading(true);
      const [trainingsRes, matchesRes, wellnessRes] = await Promise.all([
        supabase.from('training_plans').select('id, date, theme').eq('team_id', selectedPlayer.teamId),
        supabase.from('matchday_plans').select('id, date, opponent').eq('team_id', selectedPlayer.teamId),
        supabase.from('player_wellness').select('*').eq('player_id', selectedPlayer.id),
      ]);

      const combinedEvents: CalendarEvent[] = [];

      if (trainingsRes.data) {
        trainingsRes.data.forEach((t: any) => {
          combinedEvents.push({
            id: String(t.id),
            type: 'training',
            date: t.date,
            title: t.theme || 'Sessão de Treino',
            subtitle: 'Treino',
          });
        });
      }

      if (matchesRes.data) {
        matchesRes.data.forEach((m: any) => {
          combinedEvents.push({
            id: String(m.id),
            type: 'match',
            date: m.date,
            title: `vs ${m.opponent}`,
            subtitle: 'Dia de Jogo',
          });
        });
      }

      // Ordenar por data (mais recentes / próximos primeiro)
      combinedEvents.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setEvents(combinedEvents);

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
    loadAthleteSchedule();
  }, [selectedPlayer]);

  const getWellnessForEvent = (event: CalendarEvent) => {
    return wellnessList.find((w) => w.eventId === event.id && w.eventType === event.type);
  };

  const openCheckin = (event: CalendarEvent) => {
    const existing = getWellnessForEvent(event);
    setActiveEvent(event);
    setSleepQuality(existing?.sleepQuality || 4);
    setCurrentFeeling(existing?.currentFeeling || 4);
    setHasPain(existing?.hasPain || false);
    setPainLocation(existing?.painLocation || '');
    setPainDetails(existing?.painDetails || '');
  };

  const handleSaveWellness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer || !activeEvent) return;

    setSaving(true);
    const payload = {
      team_id: selectedPlayer.teamId,
      player_id: selectedPlayer.id,
      event_id: activeEvent.id,
      event_type: activeEvent.type,
      event_date: activeEvent.date,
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
      alert('Erro ao guardar questionário: ' + error.message);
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
        const exists = prev.some((w) => w.eventId === saved.eventId && w.eventType === saved.eventType);
        if (exists) {
          return prev.map((w) => (w.eventId === saved.eventId && w.eventType === saved.eventType ? saved : w));
        }
        return [saved, ...prev];
      });
      setActiveEvent(null);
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
                <span className="text-white font-bold text-sm">SP<span className="text-blue-500">.</span></span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Portal do Atleta</h1>
                <p className="text-xs text-slate-400">Identifica-te para aceder ao teu calendário</p>
              </div>
            </div>
            <button
              onClick={onExit}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              ← Voltar ao Login
            </button>
          </div>

          {/* Seletor de Equipa (se existir mais de uma) */}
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

          {/* Pesquisa Rápida */}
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
                      <img src={player.photoUrl} alt={player.name} className="w-full h-full object-cover" />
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
  // ECRÃ 2: CALENDÁRIO DE TREINOS E JOGOS DO ATLETA
  // ==========================================
  return (
    <div className="min-h-screen bg-[#090e17] text-slate-200 p-4 md:p-8 flex flex-col items-center">
      <div className="w-full max-w-3xl">
        {/* Cabeçalho do Atleta */}
        <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5 mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-lg">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-blue-600/20 border-2 border-blue-500/50 overflow-hidden flex items-center justify-center text-blue-400 font-bold text-xl">
              {selectedPlayer.photoUrl ? (
                <img src={selectedPlayer.photoUrl} alt={selectedPlayer.name} className="w-full h-full object-cover" />
              ) : (
                selectedPlayer.name.charAt(0)
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                Bem-vindo(a)
              </span>
              <h2 className="text-xl font-bold text-white">{selectedPlayer.name}</h2>
              <p className="text-xs text-slate-400">{selectedPlayer.position}</p>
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

        {/* Lista / Calendário de Eventos */}
        <div className="mb-4 flex justify-between items-center">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            📅 Calendário de Treinos e Jogos
          </h3>
          <span className="text-xs text-slate-500">{events.length} evento(s)</span>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">A carregar calendário...</div>
        ) : events.length === 0 ? (
          <div className="bg-[#151c2c] p-12 rounded-2xl border border-slate-800 text-center">
            <span className="text-4xl block mb-3 opacity-50">📅</span>
            <h4 className="text-white font-semibold">Sem treinos ou jogos agendados</h4>
            <p className="text-xs text-slate-400 mt-1">
              Quando a equipa técnica agendar um treino ou jogo, vai aparecer aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => {
              const response = getWellnessForEvent(ev);
              const isMatch = ev.type === 'match';

              return (
                <div
                  key={`${ev.type}-${ev.id}`}
                  className="bg-[#151c2c] border border-slate-800/80 hover:border-slate-700 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 border ${
                        isMatch
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                          : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                      }`}
                    >
                      {isMatch ? '🏟️' : '⚽'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                            isMatch ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/20 text-blue-300'
                          }`}
                        >
                          {ev.subtitle}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          {new Date(ev.date).toLocaleDateString('pt-PT', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                          })}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white">{ev.title}</h4>
                      {response && (
                        <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-slate-400">
                          <span>
                            Sono: <strong className="text-white">{response.sleepQuality}/5</strong>
                          </span>
                          <span>•</span>
                          <span>
                            Estado: <strong className="text-white">{response.currentFeeling}/5</strong>
                          </span>
                          <span>•</span>
                          <span className={response.hasPain ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
                            {response.hasPain ? `⚠️ Dor: ${response.painLocation || 'Reportada'}` : 'Sem dores'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => openCheckin(ev)}
                    className={`w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                      response
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-900/20'
                    }`}
                  >
                    {response ? '✓ Respondido (Editar)' : 'Responder Check-in'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ==========================================
          MODAL: QUESTIONÁRIO DE BEM-ESTAR (3 QUESTÕES)
      ========================================== */}
      {activeEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-lg w-full shadow-2xl my-auto">
            <div className="flex justify-between items-start mb-6 pb-4 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
                  Check-in • {new Date(activeEvent.date).toLocaleDateString('pt-PT')}
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">{activeEvent.title}</h3>
              </div>
              <button
                onClick={() => setActiveEvent(null)}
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