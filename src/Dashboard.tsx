import React, { useState, useEffect } from 'react';
import { TrainingPlan, MatchdayPlan, Player, PlayerWellness } from './types';
import { supabase } from './supabase';

interface DashboardProps {
  onNavigate: (tab: any) => void;
  isAdmin: boolean;
  players: Player[];
  trainingPlans: TrainingPlan[];
  matchdayPlans: MatchdayPlan[];
  onUpdateTraining: (id: string, date: string, theme: string) => Promise<void>;
  onDeleteTraining: (id: string) => Promise<void>;
  onUpdateMatchday: (id: string, date: string, opponent: string) => Promise<void>;
  onDeleteMatchday: (id: string) => Promise<void>;
}

interface AgendaItem {
  id: string;
  type: 'training' | 'match';
  date: string;
  title: string;
}

export default function Dashboard({
  onNavigate,
  isAdmin,
  players,
  trainingPlans,
  matchdayPlans,
  onUpdateTraining,
  onDeleteTraining,
  onUpdateMatchday,
  onDeleteMatchday,
}: DashboardProps) {
  const [editingItem, setEditingItem] = useState<AgendaItem | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingItem, setDeletingItem] = useState<AgendaItem | null>(null);

  // Estados do Dashboard de Wellness
  const [wellnessData, setWellnessData] = useState<PlayerWellness[]>([]);
  const [selectedEventKey, setSelectedEventKey] = useState<string>('');
  const [loadingWellness, setLoadingWellness] = useState(true);

  const activeTeam = JSON.parse(localStorage.getItem('scoutpro_active_team') || '{}');

  // Combinar treinos e jogos ordenados por data
  const agendaItems: AgendaItem[] = [
    ...trainingPlans.map((t) => ({
      id: String(t.id),
      type: 'training' as const,
      date: t.date,
      title: t.theme,
    })),
    ...matchdayPlans.map((m) => ({
      id: String(m.id),
      type: 'match' as const,
      date: m.date,
      title: m.opponent,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Selecionar automaticamente o evento mais recente para o filtro de Wellness
  useEffect(() => {
    if (agendaItems.length > 0 && !selectedEventKey) {
      setSelectedEventKey(`${agendaItems[0].type}:${agendaItems[0].id}`);
    }
  }, [agendaItems.length]);

  // Carregar respostas de Wellness da equipa ativa
  useEffect(() => {
    if (!activeTeam?.id) return;
    const fetchWellness = async () => {
      setLoadingWellness(true);
      const { data } = await supabase
        .from('player_wellness')
        .select('*')
        .eq('team_id', activeTeam.id)
        .order('created_at', { ascending: false });

      if (data) {
        setWellnessData(
          data.map((w: any) => ({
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
      setLoadingWellness(false);
    };
    fetchWellness();
  }, [activeTeam?.id]);

  // Filtrar respostas pelo evento selecionado
  const filteredWellness = wellnessData.filter((w) => {
    if (!selectedEventKey || selectedEventKey === 'ALL') return true;
    const [type, id] = selectedEventKey.split(':');
    return w.eventType === type && w.eventId === id;
  });

  // Cálculos de Percentagens
  const totalResponses = filteredWellness.length;
  const totalSquad = players.length;
  const responseRate = totalSquad > 0 ? Math.round((totalResponses / totalSquad) * 100) : 0;

  const feelingGoodCount = filteredWellness.filter((w) => w.currentFeeling >= 4).length;
  const feelingNormalCount = filteredWellness.filter((w) => w.currentFeeling === 3).length;
  const feelingBadCount = filteredWellness.filter((w) => w.currentFeeling <= 2).length;

  const pctGood = totalResponses > 0 ? Math.round((feelingGoodCount / totalResponses) * 100) : 0;
  const pctNormal = totalResponses > 0 ? Math.round((feelingNormalCount / totalResponses) * 100) : 0;
  const pctBad = totalResponses > 0 ? Math.round((feelingBadCount / totalResponses) * 100) : 0;

  const sleepGoodCount = filteredWellness.filter((w) => w.sleepQuality >= 4).length;
  const pctSleepGood = totalResponses > 0 ? Math.round((sleepGoodCount / totalResponses) * 100) : 0;

  const painCount = filteredWellness.filter((w) => w.hasPain).length;
  const pctPain = totalResponses > 0 ? Math.round((painCount / totalResponses) * 100) : 0;

  // Atletas que ainda não responderam ao evento selecionado
  const respondedPlayerIds = new Set(filteredWellness.map((w) => w.playerId));
  const missingPlayers =
    selectedEventKey && selectedEventKey !== 'ALL'
      ? players.filter((p) => !respondedPlayerIds.has(p.id))
      : [];

  const getPlayerById = (id: string) => players.find((p) => p.id === id);

  const openEditModal = (item: AgendaItem) => {
    setEditingItem(item);
    setEditDate(item.date);
    setEditTitle(item.title);
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    if (editingItem.type === 'training') {
      await onUpdateTraining(editingItem.id, editDate, editTitle);
    } else {
      await onUpdateMatchday(editingItem.id, editDate, editTitle);
    }
    setSaving(false);
    setEditingItem(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setSaving(true);
    if (deletingItem.type === 'training') {
      await onDeleteTraining(deletingItem.id);
    } else {
      await onDeleteMatchday(deletingItem.id);
    }
    setSaving(false);
    setDeletingItem(null);
  };

  const quickActions = [
    { id: 'players', label: 'Plantel', desc: 'Gerir atletas e perfis', icon: '👕' },
    { id: 'training_plan', label: 'Planear Treino', desc: 'Criar sessões e quadros', icon: '📝' },
    { id: 'matchday', label: 'Dia do Jogo', desc: '11 inicial e estratégia', icon: '🏟️' },
    { id: 'future_scouting', label: 'Adversários', desc: 'Relatórios de scouting', icon: '🔭' },
  ];

  return (
    <div className="p-2 md:p-6 max-w-6xl mx-auto space-y-8">
      {/* Cabeçalho */}
      <div className="border-b border-slate-800/60 pb-6">
        <span className="text-[10px] font-bold uppercase tracking-widest text-blue-400">
          {activeTeam.club} • {activeTeam.year}
        </span>
        <h2 className="text-2xl md:text-3xl font-bold text-white tracking-tight mt-1">
          Painel Principal
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Monitorização do estado dos atletas e gestão da agenda de treinos e jogos.
        </p>
      </div>

      {/* ==========================================
          DASHBOARD DE WELLNESS / RESPOSTAS DOS ATLETAS
      ========================================== */}
      <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5 md:p-6 shadow-lg space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-800/60">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <span>❤️‍🩹</span> Estado do Plantel (Check-in Atletas)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Percentagens de prontidão, sono e alertas de dor reportados pelos jogadores.
            </p>
          </div>

          <select
            value={selectedEventKey}
            onChange={(e) => setSelectedEventKey(e.target.value)}
            className="w-full md:w-72 bg-[#0f1523] border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-white outline-none focus:ring-1 focus:ring-blue-500"
          >
            {agendaItems.map((item) => (
              <option key={`${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>
                {item.type === 'match' ? '🏟️ Jogo:' : '⚽ Treino:'}{' '}
                {new Date(item.date).toLocaleDateString('pt-PT')} — {item.title}
              </option>
            ))}
            <option value="ALL">📊 Todos os registos (Histórico)</option>
          </select>
        </div>

        {loadingWellness ? (
          <div className="text-center py-8 text-slate-400 text-sm">A carregar respostas...</div>
        ) : totalResponses === 0 ? (
          <div className="text-center py-10 bg-[#0f1523] rounded-xl border border-dashed border-slate-800">
            <span className="text-3xl block mb-2 opacity-50">📋</span>
            <p className="text-sm text-slate-400">
              Ainda não existem respostas dos atletas para este evento.
            </p>
          </div>
        ) : (
          <>
            {/* Cartões de Percentagens */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {/* % Estão Bem */}
              <div className="bg-[#0f1523] border border-emerald-500/20 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  💪 Estão Bem (4-5)
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-white">{pctGood}%</span>
                  <span className="text-xs text-slate-400">({feelingGoodCount} atletas)</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${pctGood}%` }} />
                </div>
              </div>

              {/* % Fadiga / Não estão bem */}
              <div className="bg-[#0f1523] border border-amber-500/20 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  😮‍💨 Cansados / Mal (1-2)
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-white">{pctBad}%</span>
                  <span className="text-xs text-slate-400">
                    ({feelingBadCount} atletas • {pctNormal}% Normal)
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${pctBad}%` }} />
                </div>
              </div>

              {/* % Qualidade de Sono */}
              <div className="bg-[#0f1523] border border-blue-500/20 rounded-xl p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
                  😴 Dormiram Bem (4-5)
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-white">{pctSleepGood}%</span>
                  <span className="text-xs text-slate-400">({sleepGoodCount} atletas)</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-blue-500 h-full rounded-full" style={{ width: `${pctSleepGood}%` }} />
                </div>
              </div>

              {/* % Alertas de Dor */}
              <div
                className={`bg-[#0f1523] border rounded-xl p-4 ${
                  painCount > 0 ? 'border-red-500/40 bg-red-500/5' : 'border-slate-800'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                  ⚠️ Com Dor Reportada
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-white">{pctPain}%</span>
                  <span className="text-xs text-slate-400">({painCount} atletas)</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div className="bg-red-500 h-full rounded-full" style={{ width: `${pctPain}%` }} />
                </div>
              </div>
            </div>

            {/* Barra Global de Distribuição (Bem / Normal / Mal) */}
            <div>
              <div className="flex justify-between text-[11px] font-semibold text-slate-400 mb-1.5">
                <span>
                  Distribuição do Estado Geral ({totalResponses} de {totalSquad} atletas • {responseRate}% adesão)
                </span>
                <span className="flex gap-3">
                  <span className="text-emerald-400">● Bem {pctGood}%</span>
                  <span className="text-slate-300">● Normal {pctNormal}%</span>
                  <span className="text-amber-400">● Fadiga {pctBad}%</span>
                </span>
              </div>
              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden flex">
                {pctGood > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${pctGood}%` }} />}
                {pctNormal > 0 && <div className="bg-slate-400 h-full" style={{ width: `${pctNormal}%` }} />}
                {pctBad > 0 && <div className="bg-amber-500 h-full" style={{ width: `${pctBad}%` }} />}
              </div>
            </div>

            {/* Lista Detalhada de Respostas */}
            <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar pr-1">
              {filteredWellness.map((w) => {
                const player = getPlayerById(w.playerId);
                return (
                  <div
                    key={w.id}
                    className={`bg-[#0f1523] border rounded-xl p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                      w.hasPain ? 'border-red-500/40' : 'border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center font-bold text-xs text-white shrink-0">
                        {player?.photoUrl ? (
                          <img src={player.photoUrl} alt={player.name} className="w-full h-full object-cover" />
                        ) : (
                          (player?.name || '?').charAt(0)
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">{player?.name || 'Atleta'}</p>
                        <p className="text-[11px] text-slate-400">
                          {player?.position || '-'}
                          {w.hasPain && (
                            <span className="text-red-400 font-semibold ml-2">
                              • ⚠️ {w.painLocation || 'Dor'}
                              {w.painDetails ? `: ${w.painDetails}` : ''}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span
                        className={`px-2.5 py-1 rounded-lg border ${
                          w.sleepQuality >= 4
                            ? 'bg-blue-500/10 border-blue-500/30 text-blue-300'
                            : w.sleepQuality <= 2
                            ? 'bg-red-500/10 border-red-500/30 text-red-300'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        😴 Sono: {w.sleepQuality}/5
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg border ${
                          w.currentFeeling >= 4
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : w.currentFeeling <= 2
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        💪 Estado: {w.currentFeeling}/5
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Atletas em falta */}
            {missingPlayers.length > 0 && (
              <div className="pt-2 border-t border-slate-800/60">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                  Por responder ({missingPlayers.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {missingPlayers.map((p) => (
                    <span
                      key={p.id}
                      className="text-[11px] bg-slate-800/60 text-slate-400 px-2.5 py-1 rounded-lg border border-slate-700/50"
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Atalhos Rápidos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {quickActions.map((action) => (
          <button
            key={action.id}
            onClick={() => onNavigate(action.id)}
            className="bg-[#151c2c] hover:bg-slate-800/80 border border-slate-800/80 hover:border-blue-500/40 p-5 rounded-2xl text-left transition-all group shadow-sm"
          >
            <span className="text-2xl block mb-3 group-hover:scale-110 transition-transform w-fit">
              {action.icon}
            </span>
            <h3 className="text-sm font-bold text-white">{action.label}</h3>
            <p className="text-xs text-slate-400 mt-1">{action.desc}</p>
          </button>
        ))}
      </div>

      {/* Agenda de Treinos e Jogos Pré-definidos */}
      <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5 md:p-6 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6 pb-4 border-b border-slate-800/60">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <span>📅</span> Treinos e Jogos Agendados
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isAdmin
                ? 'Modo Administrador: pode editar ou eliminar qualquer treino ou jogo abaixo.'
                : 'Consulte o calendário de treinos e jogos definidos.'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onNavigate('training_plan')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600/10 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/20 transition-colors"
            >
              + Treino
            </button>
            <button
              onClick={() => onNavigate('matchday')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-400 hover:bg-amber-500 hover:text-white border border-amber-500/20 transition-colors"
            >
              + Jogo
            </button>
          </div>
        </div>

        {agendaItems.length === 0 ? (
          <div className="text-center py-10 bg-[#0f1523] rounded-xl border border-dashed border-slate-800">
            <p className="text-sm text-slate-400">Ainda não existem treinos ou jogos agendados.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {agendaItems.map((item) => {
              const isMatch = item.type === 'match';
              return (
                <div
                  key={`${item.type}-${item.id}`}
                  className="bg-[#0f1523] border border-slate-800/80 hover:border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 border ${
                        isMatch
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                          : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                      }`}
                    >
                      {isMatch ? '🏟️' : '⚽'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                            isMatch ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/20 text-blue-300'
                          }`}
                        >
                          {isMatch ? 'Jogo' : 'Treino'}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          {new Date(item.date).toLocaleDateString('pt-PT')}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white">
                        {isMatch ? `vs ${item.title}` : item.title}
                      </h4>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex gap-2 w-full sm:w-auto justify-end">
                      <button
                        onClick={() => openEditModal(item)}
                        className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/10 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/20 transition-colors"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => setDeletingItem(item)}
                        className="flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500 hover:text-white border border-red-500/20 transition-colors"
                      >
                        Eliminar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL DE EDIÇÃO RÁPIDA (ADMIN) */}
      {editingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0b1121]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-1">
              Editar {editingItem.type === 'match' ? 'Jogo' : 'Treino'}
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              Altere a data ou o {editingItem.type === 'match' ? 'adversário' : 'tema da sessão'}.
            </p>

            <form onSubmit={handleConfirmEdit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Data *
                </label>
                <input
                  required
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full bg-[#0f1523] border border-slate-700 rounded-lg p-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  {editingItem.type === 'match' ? 'Adversário *' : 'Tema do Treino *'}
                </label>
                <input
                  required
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[#0f1523] border border-slate-700 rounded-lg p-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-3 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors disabled:opacity-50"
                >
                  {saving ? 'A guardar...' : 'Guardar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE ELIMINAÇÃO (ADMIN) */}
      {deletingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0b1121]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">
              Eliminar {deletingItem.type === 'match' ? 'Jogo' : 'Treino'}
            </h3>
            <p className="text-sm text-slate-400 mb-6">
              Tem a certeza que deseja eliminar{' '}
              <strong className="text-white">
                {deletingItem.type === 'match' ? `vs ${deletingItem.title}` : deletingItem.title}
              </strong>{' '}
              ({new Date(deletingItem.date).toLocaleDateString('pt-PT')})? Esta ação não pode ser desfeita.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {saving ? 'A eliminar...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}