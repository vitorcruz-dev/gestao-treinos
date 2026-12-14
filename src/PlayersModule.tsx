import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabase';

interface SquadPlayer {
  id: string;
  teamId: string;
  name: string;
  age: number;
  position: string;
  preferredFoot: string;
  birthDate?: string;
  notes?: string;
  photoUrl?: string;
  pin?: string;
}

const POSITION_OPTIONS = [
  { value: 'GR', label: 'GR — Guarda-Redes' },
  { value: 'DEF', label: 'DEF — Defesa' },
  { value: 'MED', label: 'MED — Médio' },
  { value: 'AVA', label: 'AVA — Avançado' },
];

const FOOT_OPTIONS = ['Direito', 'Esquerdo', 'Ambidestro'];

function getPlayerSector(pos: string): 'GR' | 'DEF' | 'MED' | 'AVA' {
  const p = (pos || '').toLowerCase();
  if (p.includes('gr') || p.includes('guarda')) return 'GR';
  if (
    p.includes('def') ||
    p.includes('lat') ||
    p.includes('central') ||
    p === 'dc' ||
    p === 'le' ||
    p === 'ld'
  ) {
    return 'DEF';
  }
  if (
    p.includes('ava') ||
    p.includes('ext') ||
    p.includes('pont') ||
    p === 'pl' ||
    p === 'ee' ||
    p === 'ed'
  ) {
    return 'AVA';
  }
  return 'MED';
}

function calculateAgeFromBirthDate(isoDate: string): number | null {
  if (!isoDate) return null;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return null;
  const today = new Date();
  let age = today.getFullYear() - parts[0];
  const monthDiff = today.getMonth() + 1 - parts[1];
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parts[2])) {
    age--;
  }
  return age >= 0 ? age : null;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 320;
        let width = img.width;
        let height = img.height;

        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Imagem inválida'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Falha ao ler ficheiro'));
    reader.readAsDataURL(file);
  });
}

export default function PlayersModule(): React.ReactElement {
  const [players, setPlayers] = useState<SquadPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'ALL' | 'GR' | 'DEF' | 'MED' | 'AVA'>('ALL');

  // Estados do Formulário (Criar / Editar Atleta)
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<SquadPlayer | null>(null);
  const [name, setName] = useState('');
  const [position, setPosition] = useState('MED');
  const [preferredFoot, setPreferredFoot] = useState('Direito');
  const [birthDate, setBirthDate] = useState('');
  const [age, setAge] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Modais Internos: Repor PIN, Eliminar Atleta e Avisos
  const [resetPinTarget, setResetPinTarget] = useState<SquadPlayer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SquadPlayer | null>(null);
  const [feedbackModal, setFeedbackModal] = useState<{
    title: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  const activeTeam = JSON.parse(localStorage.getItem('scoutpro_active_team') || '{}');

  const mapRowToPlayer = (row: any): SquadPlayer => ({
    id: row.id,
    teamId: row.team_id,
    name: row.name || '',
    age: row.age || 0,
    position: row.position || 'MED',
    preferredFoot: row.preferred_foot || 'Direito',
    birthDate: row.birth_date || '',
    notes: row.notes || '',
    photoUrl: row.photo_url || '',
    pin: row.pin ? String(row.pin).trim() : '0000',
  });

  useEffect(() => {
    if (!activeTeam?.id) return;
    const fetchPlayers = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .eq('team_id', activeTeam.id)
        .order('name', { ascending: true });

      if (error) {
        setFeedbackModal({
          title: 'Erro ao carregar plantel',
          message: error.message,
          isError: true,
        });
      } else if (data) {
        setPlayers(data.map(mapRowToPlayer));
      }
      setLoading(false);
    };
    fetchPlayers();
  }, [activeTeam?.id]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const matchesName = p.name.toLowerCase().includes(search.toLowerCase());
      const matchesSector =
        sectorFilter === 'ALL' || getPlayerSector(p.position) === sectorFilter;
      return matchesName && matchesSector;
    });
  }, [players, search, sectorFilter]);

  const openCreateModal = () => {
    setEditingPlayer(null);
    setName('');
    setPosition('MED');
    setPreferredFoot('Direito');
    setBirthDate('');
    setAge('');
    setNotes('');
    setPhotoUrl('');
    setShowFormModal(true);
  };

  const openEditModal = (player: SquadPlayer) => {
    setEditingPlayer(player);
    setName(player.name);
    setPosition(player.position || 'MED');
    setPreferredFoot(player.preferredFoot || 'Direito');
    setBirthDate(player.birthDate || '');
    setAge(player.age ? String(player.age) : '');
    setNotes(player.notes || '');
    setPhotoUrl(player.photoUrl || '');
    setShowFormModal(true);
  };

  const handleBirthDateChange = (val: string) => {
    setBirthDate(val);
    const computedAge = calculateAgeFromBirthDate(val);
    if (computedAge !== null) {
      setAge(String(computedAge));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
    } catch (err: any) {
      setFeedbackModal({
        title: 'Erro na imagem',
        message: err?.message || 'Não foi possível processar a fotografia.',
        isError: true,
      });
    }
  };

  const handleSavePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTeam?.id || !name.trim()) return;

    setSaving(true);

    if (editingPlayer) {
      const updatePayload = {
        name: name.trim(),
        age: age ? Number(age) : 0,
        position,
        preferred_foot: preferredFoot,
        birth_date: birthDate || null,
        notes: notes.trim() || null,
        photo_url: photoUrl || null,
      };

      const { data, error } = await supabase
        .from('players')
        .update(updatePayload)
        .eq('id', editingPlayer.id)
        .select()
        .single();

      setSaving(false);

      if (error) {
        setFeedbackModal({
          title: 'Erro ao atualizar atleta',
          message: error.message,
          isError: true,
        });
        return;
      }

      if (data) {
        const updated = mapRowToPlayer(data);
        setPlayers((prev) =>
          prev
            .map((p) => (p.id === updated.id ? updated : p))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
      }
      setShowFormModal(false);
    } else {
      const insertPayload = {
        team_id: activeTeam.id,
        name: name.trim(),
        age: age ? Number(age) : 0,
        position,
        preferred_foot: preferredFoot,
        birth_date: birthDate || null,
        notes: notes.trim() || null,
        photo_url: photoUrl || null,
        pin: '0000',
      };

      const { data, error } = await supabase
        .from('players')
        .insert([insertPayload])
        .select()
        .single();

      setSaving(false);

      if (error) {
        setFeedbackModal({
          title: 'Erro ao criar atleta',
          message: error.message,
          isError: true,
        });
        return;
      }

      if (data) {
        const created = mapRowToPlayer(data);
        setPlayers((prev) =>
          [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
        );
      }
      setShowFormModal(false);
    }
  };

  // ==========================================
  // REPOR PIN DO ATLETA PARA 0000
  // ==========================================
  const handleConfirmResetPin = async () => {
    if (!resetPinTarget) return;
    setSaving(true);

    const { error } = await supabase
      .from('players')
      .update({ pin: '0000' })
      .eq('id', resetPinTarget.id);

    setSaving(false);

    if (error) {
      const targetName = resetPinTarget.name;
      setResetPinTarget(null);
      setFeedbackModal({
        title: 'Erro ao repor PIN',
        message: `Não foi possível repor o PIN de ${targetName}: ${error.message}`,
        isError: true,
      });
      return;
    }

    const resetId = resetPinTarget.id;
    const resetName = resetPinTarget.name;

    setPlayers((prev) =>
      prev.map((p) => (p.id === resetId ? { ...p, pin: '0000' } : p))
    );
    if (editingPlayer && editingPlayer.id === resetId) {
      setEditingPlayer({ ...editingPlayer, pin: '0000' });
    }

    setResetPinTarget(null);
    setFeedbackModal({
      title: '🔑 PIN Reposto',
      message: `O PIN de acesso de ${resetName} foi reposto para 0000.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);

    const { error } = await supabase
      .from('players')
      .delete()
      .eq('id', deleteTarget.id);

    setSaving(false);

    if (error) {
      setDeleteTarget(null);
      setFeedbackModal({
        title: 'Erro ao eliminar atleta',
        message: error.message,
        isError: true,
      });
      return;
    }

    setPlayers((prev) => prev.filter((p) => p.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  const hasCustomPositionOption =
    position && !POSITION_OPTIONS.some((opt) => opt.value === position);
  const hasCustomFootOption =
    preferredFoot && !FOOT_OPTIONS.includes(preferredFoot);

  return (
    <div className="p-2 md:p-6 max-w-6xl mx-auto space-y-6 relative">
      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6">
        <div>
          <h2 className="text-2xl font-semibold text-white tracking-tight mb-1">
            👕 Plantel ({players.length})
          </h2>
          <p className="text-sm text-slate-400">
            Gestão de fichas individuais e reposição do PIN de acesso dos atletas.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-lg transition-colors flex items-center gap-2"
        >
          <span>+</span> Adicionar Atleta
        </button>
      </div>

      {/* Pesquisa e Filtro por Setor */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Pesquisar atleta pelo nome..."
          className="flex-1 bg-[#151c2c] border border-slate-800 focus:border-blue-500 rounded-xl px-4 py-2.5 text-sm text-white outline-none"
        />

        <div className="flex gap-1.5 overflow-x-auto custom-scrollbar pb-1 sm:pb-0">
          {(['ALL', 'GR', 'DEF', 'MED', 'AVA'] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectorFilter(sec)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                sectorFilter === sec
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#151c2c] border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {sec === 'ALL' ? 'Todos' : sec}
            </button>
          ))}
        </div>
      </div>

      {/* Grelha de Atletas */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-sm">A carregar plantel...</div>
      ) : filteredPlayers.length === 0 ? (
        <div className="bg-[#151c2c] p-12 rounded-2xl border border-dashed border-slate-800 text-center">
          <span className="text-4xl block mb-3 opacity-50">👕</span>
          <h3 className="text-white font-semibold">Nenhum atleta encontrado</h3>
          <p className="text-xs text-slate-400 mt-1">
            Adicione jogadores ao plantel ou ajuste os filtros de pesquisa.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPlayers.map((player) => {
            const isDefaultPin = !player.pin || player.pin === '0000';

            return (
              <div
                key={player.id}
                className="bg-[#151c2c] border border-slate-800/90 hover:border-slate-700 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm transition-colors"
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-full bg-blue-600/20 border-2 border-blue-500/30 overflow-hidden flex items-center justify-center text-blue-400 font-bold text-lg shrink-0">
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

                    <div className="flex-1 overflow-hidden">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-blue-600/20 text-blue-400 border border-blue-500/30">
                          {player.position}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            isDefaultPin
                              ? 'bg-slate-800/80 border-slate-700 text-slate-400'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                          }`}
                        >
                          {isDefaultPin ? '🔑 PIN: 0000' : '🔒 PIN Personalizado'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white truncate mt-1.5">
                        {player.name}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {player.age ? `${player.age} anos` : 'Idade n/d'} • Pé{' '}
                        {player.preferredFoot || 'n/d'}
                      </p>
                    </div>
                  </div>

                  {player.notes && (
                    <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-slate-800/70 line-clamp-2">
                      {player.notes}
                    </p>
                  )}
                </div>

                {/* Botões de Ação */}
                <div className="flex items-center gap-2 pt-3 border-t border-slate-800/70">
                  <button
                    type="button"
                    onClick={() => setResetPinTarget(player)}
                    title="Repor PIN do atleta para 0000"
                    className="flex-1 py-2 px-2.5 rounded-xl text-xs font-semibold bg-amber-500/10 text-amber-300 hover:bg-amber-500 hover:text-slate-950 border border-amber-500/25 transition-colors flex items-center justify-center gap-1"
                  >
                    <span>🔑</span> Repor PIN
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(player)}
                    className="flex-1 py-2 px-2.5 rounded-xl text-xs font-semibold bg-blue-500/10 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/25 transition-colors"
                  >
                    ✏️ Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(player)}
                    title="Eliminar atleta"
                    className="w-9 h-9 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white border border-red-500/25 flex items-center justify-center transition-colors shrink-0"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==========================================
          MODAL: CRIAR / EDITAR ATLETA
      ========================================== */}
      {showFormModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-lg w-full shadow-2xl my-auto">
            <div className="flex justify-between items-center pb-4 mb-5 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white">
                {editingPlayer ? '✏️ Editar Atleta' : '+ Novo Atleta'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePlayer} className="space-y-4">
              {/* Fotografia */}
              <div className="flex items-center gap-4 bg-[#0f1523] p-3.5 rounded-xl border border-slate-800">
                <div className="w-14 h-14 rounded-full bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center text-white font-bold text-lg shrink-0">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    (name || '?').charAt(0).toUpperCase()
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-block px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer border border-slate-700 transition-colors">
                    📷 Carregar Foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="ml-2 text-xs text-red-400 hover:text-red-300 font-semibold"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nome Completo *
                </label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Hugo Meleiro"
                  className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Posição *
                  </label>
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none"
                  >
                    {POSITION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {hasCustomPositionOption && (
                      <option value={position}>{position}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Pé Preferido
                  </label>
                  <select
                    value={preferredFoot}
                    onChange={(e) => setPreferredFoot(e.target.value)}
                    className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none"
                  >
                    {FOOT_OPTIONS.map((foot) => (
                      <option key={foot} value={foot}>
                        {foot}
                      </option>
                    ))}
                    {hasCustomFootOption && (
                      <option value={preferredFoot}>{preferredFoot}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Data de Nascimento
                  </label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => handleBirthDateChange(e.target.value)}
                    className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Idade
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Ex: 19"
                    className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Notas / Observações
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Características técnicas, histórico físico, observações..."
                  className="w-full bg-[#0f1523] border border-slate-700 focus:border-blue-500 rounded-xl p-2.5 text-sm text-white outline-none custom-scrollbar"
                />
              </div>

              {/* Secção de Reposição de PIN dentro da Edição */}
              {editingPlayer && (
                <div className="bg-[#0f1523] border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-white block">
                      Acesso Portal do Atleta
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Estado atual:{' '}
                      {!editingPlayer.pin || editingPlayer.pin === '0000'
                        ? 'PIN padrão (0000)'
                        : 'PIN personalizado pelo atleta'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResetPinTarget(editingPlayer)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-500 hover:text-slate-950 border border-amber-500/30 transition-colors shrink-0"
                  >
                    🔑 Repor 0000
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-colors disabled:opacity-50"
                >
                  {saving ? 'A guardar...' : 'Guardar Atleta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          MODAL INTERNO: CONFIRMAR REPOSIÇÃO DE PIN
      ========================================== */}
      {resetPinTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">🔑 Repor PIN de Acesso</h3>
            <p className="text-sm text-slate-400 mb-6">
              Deseja repor o PIN de{' '}
              <strong className="text-white">{resetPinTarget.name}</strong> para o valor por
              defeito (<strong className="text-amber-300">0000</strong>)?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setResetPinTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmResetPin}
                className="px-4 py-2 rounded-lg text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors disabled:opacity-50"
              >
                {saving ? 'A repor...' : 'Repor para 0000'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          MODAL INTERNO: CONFIRMAR ELIMINAÇÃO
      ========================================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2">🗑️ Eliminar Atleta</h3>
            <p className="text-sm text-slate-400 mb-6">
              Tem a certeza que deseja eliminar{' '}
              <strong className="text-white">{deleteTarget.name}</strong> do plantel? Esta ação
              não pode ser desfeita.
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
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                {saving ? 'A eliminar...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          MODAL INTERNO: CONFIRMAÇÃO / ERRO
      ========================================== */}
      {feedbackModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#090e17]/85 backdrop-blur-sm p-4">
          <div className="bg-[#151c2c] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <h3
              className={`text-lg font-bold mb-2 ${
                feedbackModal.isError ? 'text-red-400' : 'text-white'
              }`}
            >
              {feedbackModal.title}
            </h3>
            <p className="text-sm text-slate-400 mb-6">{feedbackModal.message}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFeedbackModal(null)}
                className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors"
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