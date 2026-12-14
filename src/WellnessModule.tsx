import React, { useState, useEffect } from 'react';
import { TrainingPlan, MatchdayPlan, Player, PlayerWellness } from './types';
import { supabase } from './supabase';

interface WellnessModuleProps {
  players: Player[];
  trainingPlans: TrainingPlan[];
  matchdayPlans: MatchdayPlan[];
}

interface AgendaItem {
  id: string;
  type: 'training' | 'match';
  date: string;
  title: string;
}

export default function WellnessModule({
  players,
  trainingPlans,
  matchdayPlans,
}: WellnessModuleProps) {
  const [wellnessData, setWellnessData] = useState<PlayerWellness[]>([]);
  const [selectedEventKey, setSelectedEventKey] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Estados do Modal de Eliminação e Alertas
  const [deleteTarget, setDeleteTarget] = useState<PlayerWellness | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  const activeTeam = JSON.parse(localStorage.getItem('scoutpro_active_team') || '{}');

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

  useEffect(() => {
    if (agendaItems.length > 0 && !selectedEventKey) {
      setSelectedEventKey(`${agendaItems[0].type}:${agendaItems[0].id}`);
    }
  }, [agendaItems.length, selectedEventKey]);

  useEffect(() => {
    if (!activeTeam?.id) return;
    const fetchWellness = async () => {
      setLoading(true);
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
      setLoading(false);
    };
    fetchWellness();
  }, [activeTeam?.id]);

  const filteredWellness = wellnessData.filter((w) => {
    if (!selectedEventKey || selectedEventKey === 'ALL') return true;
    const [type, id] = selectedEventKey.split(':');
    return w.eventType === type && w.eventId === id;
  });

  // Eliminar resposta individual
  const handleDeleteSingle = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);

    const { error } = await supabase
      .from('player_wellness')
      .delete()
      .eq('id', deleteTarget.id);

    setDeleting(false);

    if (error) {
      setDeleteTarget(null);
      setAlertMessage(`Erro ao eliminar resposta: ${error.message}`);
      return;
    }

    setWellnessData((prev) => prev.filter((w) => w.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  // Eliminar todas as respostas do filtro selecionado
  const handleDeleteFiltered = async () => {
    const idsToDelete = filteredWellness
      .map((w) => w.id)
      .filter((id): id is string => Boolean(id));

    if (idsToDelete.length === 0) {
      setConfirmClearAll(false);
      return;
    }

    setDeleting(true);
    const { error } = await supabase
      .from('player_wellness')
      .delete()
      .in('id', idsToDelete);

    setDeleting(false);

    if (error) {
      setConfirmClearAll(false);
      setAlertMessage(`Erro ao limpar respostas: ${error.message}`);
      return;
    }

    const removedSet = new Set(idsToDelete);
    setWellnessData((prev) => prev.filter((w) => !w.id || !removedSet.has(w.id)));
    setConfirmClearAll(false);
  };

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

  const respondedPlayerIds = new Set(filteredWellness.map((w) => w.playerId));
  const missingPlayers =
    selectedEventKey && selectedEventKey !== 'ALL'
      ? players.filter((p) => !respondedPlayerIds.has(p.id))
      : [];

  const getPlayerById = (id: string) => players.find((p) => p.id === id);

  const getEventLabel = (w: PlayerWellness) => {
    const found = agendaItems.find((a) => a.type === w.eventType && a.id === w.eventId);
    const dateStr = new Date(w.eventDate).toLocaleDateString('pt-PT');
    if (found) {
      return `${w.eventType === 'match' ? '🏟️ vs' : '⚽'} ${found.title} (${dateStr})`;
    }
    return `${w.eventType === 'match' ? '🏟️ Jogo' : '⚽ Treino'} (${dateStr})`;
  };

  return (
    <div className="p-2 md:p-6 max-w-6xl mx-auto space-y-6 relative">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6">
        <div>
          <h2 className="text-2xl font-semibold text-white tracking-tight mb-1">
            ❤️‍🩹 Estado do Plantel (Wellness)
          </h2>
          <p className="text-sm text-slate-400">
            Monitorização das respostas de sono, fadiga e alertas de dor dos atletas.
          </p>
        </div>

        <select
          value={selectedEventKey}
          onChange={(e) => setSelectedEventKey(e.target.value)}
          className="w-full md:w-80 bg-[#151c2c] border border-slate-700 rounded-xl px-4 py-2.5 text-xs font-semibold text-white outline-none focus:ring-1 focus:ring-blue-500"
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

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">A carregar respostas...</div>
      ) : totalResponses === 0 ? (
        <div className="bg-[#151c2c] p-12 rounded-2xl border border-dashed border-slate-800 text-center">
          <span className="text-4xl block mb-3 opacity-50">📋</span>
          <h3 className="text-white font-semibold">Sem respostas registadas</h3>
          <p className="text-xs text-slate-400 mt-1">
            Ainda não existem check-ins dos atletas para este evento.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Cartões de Percentagens */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#151c2c] border border-emerald-500/20 rounded-2xl p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                💪 Estão Bem (4-5)
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">{pctGood}%</span>
                <span className="text-xs text-slate-400">({feelingGoodCount})</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${pctGood}%` }} />
              </div>
            </div>

            <div className="bg-[#151c2c] border border-amber-500/20 rounded-2xl p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                😮‍💨 Cansados / Mal (1-2)
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">{pctBad}%</span>
                <span className="text-xs text-slate-400">({feelingBadCount})</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                <div className="bg-amber-500 h-full rounded-full" style={{ width: `${pctBad}%` }} />
              </div>
            </div>

            <div className="bg-[#151c2c] border border-blue-500/20 rounded-2xl p-5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
                😴 Dormiram Bem (4-5)
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">{pctSleepGood}%</span>
                <span className="text-xs text-slate-400">({sleepGoodCount})</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                <div className="bg-blue-500 h-full rounded-full" style={{ width: `${pctSleepGood}%` }} />
              </div>
            </div>

            <div
              className={`bg-[#151c2c] border rounded-2xl p-5 ${
                painCount > 0 ? 'border-red-500/40 bg-red-500/5' : 'border-slate-800'
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                ⚠️ Com Dor Reportada
              </span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-3xl font-black text-white">{pctPain}%</span>
                <span className="text-xs text-slate-400">({painCount})</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                <div className="bg-red-500 h-full rounded-full" style={{ width: `${pctPain}%` }} />
              </div>
            </div>
          </div>

          {/* Barra Global de Distribuição */}
          <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5">
            <div className="flex flex-col sm:flex-row justify-between text-xs font-semibold text-slate-400 mb-2 gap-2">
              <span>
                {selectedEventKey === 'ALL'
                  ? `Total no histórico: ${totalResponses} resposta(s)`
                  : `Adesão: ${totalResponses} de ${totalSquad} atletas (${responseRate}%)`}
              </span>
              <span className="flex gap-4">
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
          <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5 space-y-3">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Respostas Individuais ({filteredWellness.length})
              </h3>
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/20 transition-colors"
              >
                🗑️ Limpar Respostas ({filteredWellness.length})
              </button>
            </div>

            {filteredWellness.map((w) => {
              const player = getPlayerById(w.playerId);
              return (
                <div
                  key={w.id}
                  className={`bg-[#0f1523] border rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                    w.hasPain ? 'border-red-500/40' : 'border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center font-bold text-xs text-white shrink-0">
                      {player?.photoUrl ? (
                        <img src={player.photoUrl} alt={player.name} className="w-full h-full object-cover" />
                      ) : (
                        (player?.name || '?').charAt(0)
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-white">{player?.name || 'Atleta'}</p>
                        {selectedEventKey === 'ALL' && (
                          <span className="text-[10px] font-semibold bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                            {getEventLabel(w)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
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

                  <div className="flex items-center gap-2 text-xs font-bold w-full sm:w-auto justify-end">
                    <span
                      className={`px-3 py-1.5 rounded-lg border ${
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
                      className={`px-3 py-1.5 rounded-lg border ${
                        w.currentFeeling >= 4
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : w.currentFeeling <= 2
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      💪 Estado: {w.currentFeeling}/5
                    </span>
                    <button
                      type="button"
                      title="Eliminar resposta"
                      onClick={() => setDeleteTarget(w)}
                      className="w-8 h-8 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/20 flex items-center justify-center transition-colors shrink-0"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Atletas por Responder */}
          {missingPlayers.length > 0 && (
            <div className="bg-[#151c2c] border border-slate-800/80 rounded-2xl p-5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-3">
                ⏳ Por responder ({missingPlayers.length})
              </span>
              <div className="flex flex-wrap gap-2">
                {missingPlayers.map((p) => (
                  <span
                    key={p.id}
                    className="text-xs bg-[#0f1523] text-slate-300 px-3 py-1.5 rounded-lg border border-slate-800"
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Interno: Confirmar Eliminação Individual */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">🗑️ Eliminar Resposta</h3>
            <p className="text-sm text-slate-400 mb-6">
              Tem a certeza que deseja eliminar o check-in de{' '}
              <strong className="text-white">
                {getPlayerById(deleteTarget.playerId)?.name || 'este atleta'}
              </strong>
              ? O atleta passará novamente para a lista de pendentes neste evento.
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
                disabled={deleting}
                onClick={handleDeleteSingle}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {deleting ? 'A eliminar...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Interno: Confirmar Limpeza em Lote */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">🗑️ Limpar Respostas</h3>
            <p className="text-sm text-slate-400 mb-6">
              Tem a certeza que deseja eliminar todas as{' '}
              <strong className="text-white">{filteredWellness.length} resposta(s)</strong>{' '}
              listadas neste filtro? Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteFiltered}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {deleting ? 'A eliminar...' : 'Eliminar Tudo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Interno: Aviso de Erro */}
      {alertMessage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/80 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">Erro</h3>
            <p className="text-sm text-slate-400 mb-6">{alertMessage}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAlertMessage(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}