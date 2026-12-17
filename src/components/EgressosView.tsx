import React, { useMemo, useState } from 'react';
import { FolderOpen, Pencil, Plus, Search, Trash2, Upload, User } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { buildFotoPasta, clampString, compressImageToDataUrl, normalizeTitleCase } from '../lib/utils';
import {
  Egresso,
  FIELD_LIMITS,
  REGIMES_EGRESSO,
  RegimeEgresso,
} from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface EgressosViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function EgressosView({ state, onSave, onDelete }: EgressosViewProps) {
  const [search, setSearch] = useState('');
  const [regimeFilter, setRegimeFilter] = useState<string>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Egresso | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [nome, setNome] = useState('');
  const [fotoPasta, setFotoPasta] = useState('');
  const [fotoData, setFotoData] = useState('');
  const [regime, setRegime] = useState<RegimeEgresso>('Semiaberto');
  const [profissaoId, setProfissaoId] = useState('');
  const [cursoIds, setCursoIds] = useState<string[]>([]);
  const [equipeTrabalhoId, setEquipeTrabalhoId] = useState('');
  const [obs, setObs] = useState('');

  const profMap = useMemo(
    () => new Map(state.profissoes.map((p) => [p.id, p.nome])),
    [state.profissoes]
  );
  const cursoMap = useMemo(
    () => new Map(state.cursos.map((c) => [c.id, c.nome])),
    [state.cursos]
  );
  const equipeMap = useMemo(
    () => new Map(state.equipesTrabalho.map((et) => [et.id, et.nome])),
    [state.equipesTrabalho]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.egressos.filter((eg) => {
      const matchesRegime = regimeFilter === 'todos' || eg.regime === regimeFilter;
      const matchesQuery =
        !q ||
        eg.nome.toLowerCase().includes(q) ||
        eg.cpf.toLowerCase().includes(q) ||
        eg.rg.toLowerCase().includes(q);
      return matchesRegime && matchesQuery;
    });
  }, [state.egressos, search, regimeFilter]);

  const {
    sortedItems: sortedEgressos,
    sortConfig,
    requestSort,
  } = useTableSort(
    filtered,
    {
      nome: (eg) => eg.nome,
      cpf: (eg) => eg.cpf,
      regime: (eg) => eg.regime,
      profissao: (eg) => (eg.profissaoId ? profMap.get(eg.profissaoId) || '' : ''),
      equipe: (eg) => (eg.equipeTrabalhoId ? equipeMap.get(eg.equipeTrabalhoId) || '' : ''),
    },
    { key: 'nome', direction: 'asc' }
  );

  const openNew = () => {
    setEditing(null);
    setCpf('');
    setRg('');
    setNome('');
    setFotoPasta('');
    setFotoData('');
    setRegime('Semiaberto');
    setProfissaoId(state.profissoes[0]?.id || '');
    setCursoIds([]);
    setEquipeTrabalhoId(state.equipesTrabalho[0]?.id || '');
    setObs('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (eg: Egresso) => {
    setEditing(eg);
    setCpf(eg.cpf);
    setRg(eg.rg);
    setNome(eg.nome);
    setFotoPasta(eg.fotoPasta || buildFotoPasta(eg.cpf, eg.nome));
    setFotoData(eg.fotoData || '');
    setRegime(eg.regime);
    setProfissaoId(eg.profissaoId || '');
    setCursoIds(eg.cursoIds || []);
    setEquipeTrabalhoId(eg.equipeTrabalhoId || '');
    setObs(eg.obs || '');
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setFotoData(compressed);
      setFotoPasta(buildFotoPasta(cpf, nome));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao processar foto.');
    }
  };

  const toggleCurso = (cursoId: string) => {
    setCursoIds((prev) => {
      if (prev.includes(cursoId)) return prev.filter((id) => id !== cursoId);
      if (prev.length >= FIELD_LIMITS.maxCursos) return prev;
      return [...prev, cursoId];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cpfClean = clampString(cpf, FIELD_LIMITS.cpf);
    if (cpfClean.length < 11) {
      setFormError('Informe um CPF válido (mínimo 11 caracteres).');
      return;
    }
    const nomeNormalizado = clampString(normalizeTitleCase(nome), FIELD_LIMITS.nome);
    if (nomeNormalizado.length < 2) {
      setFormError('Informe o nome completo do egresso.');
      return;
    }
    const pastaFinal = clampString(fotoPasta || buildFotoPasta(cpfClean, nomeNormalizado), 200);
    setSaving(true);
    setFormError('');
    try {
      await onSave('egressos', editing?.id || null, {
        cpf: cpfClean,
        rg: clampString(rg, FIELD_LIMITS.rg),
        nome: nomeNormalizado,
        fotoPasta: pastaFinal,
        fotoData: fotoData.slice(0, FIELD_LIMITS.fotoData),
        regime,
        profissaoId,
        cursoIds: cursoIds.slice(0, FIELD_LIMITS.maxCursos),
        equipeTrabalhoId,
        obs: clampString(obs, FIELD_LIMITS.obs),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao salvar egresso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cadastro de Egressos"
        subtitle="Controle documental, pasta dedicada de fotos, regime, qualificação e equipe de trabalho."
        action={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Egresso</span>
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, CPF ou RG..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setRegimeFilter('todos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              regimeFilter === 'todos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Todos
          </button>
          {REGIMES_EGRESSO.map((reg) => (
            <button
              key={reg}
              type="button"
              onClick={() => setRegimeFilter(reg)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                regimeFilter === reg ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {reg}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum egresso cadastrado"
          description="Adicione egressos para gerenciar equipes de trabalho, frequência e avaliações."
          actionLabel="Cadastrar Egresso"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Identificação / Foto"
                    sortKey="nome"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Documentos"
                    sortKey="cpf"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Regime"
                    sortKey="regime"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Profissão / Cursos"
                    sortKey="profissao"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Equipe de Trabalho"
                    sortKey="equipe"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedEgressos.map((eg) => {
                  const tone =
                    eg.regime === 'Aberto'
                      ? 'success'
                      : eg.regime === 'Semiaberto' || eg.regime === 'Monitorado'
                      ? 'warning'
                      : 'danger';
                  const cursosNomes = (eg.cursoIds || [])
                    .map((cid) => cursoMap.get(cid))
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={eg.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                            {eg.fotoData ? (
                              <img
                                src={eg.fotoData}
                                alt={eg.nome}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900">{eg.nome}</div>
                            <div className="text-xs font-mono text-slate-400 truncate max-w-[220px]">
                              {eg.fotoPasta || buildFotoPasta(eg.cpf, eg.nome)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div>CPF: {eg.cpf}</div>
                        <div className="text-slate-500">RG: {eg.rg}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText label={eg.regime} tone={tone} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">
                          {eg.profissaoId ? profMap.get(eg.profissaoId) || '—' : '—'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {cursosNomes || 'Sem cursos vinculados'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {eg.equipeTrabalhoId ? equipeMap.get(eg.equipeTrabalhoId) || '—' : '—'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(eg)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete('egressos', eg.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md ml-1"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Egresso' : 'Cadastrar Egresso'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          {/* Foto em pasta dedicada */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              {fotoData ? (
                <img
                  src={fotoData}
                  alt="Pré-visualização"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-slate-400" />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Selecionar Foto</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {fotoData && (
                  <button
                    type="button"
                    onClick={() => setFotoData('')}
                    className="text-xs text-rose-700 hover:underline"
                  >
                    Remover foto
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={fotoPasta}
                  onChange={(e) => setFotoPasta(e.target.value)}
                  placeholder="egressos_fotos/cpf_nome.jpg"
                  className="w-full px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CPF *</label>
              <input
                type="text"
                required
                value={cpf}
                onChange={(e) => setCpf(e.target.value)}
                placeholder="000.000.000-00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RG *</label>
              <input
                type="text"
                required
                value={rg}
                onChange={(e) => setRg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nome Completo *</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onBlur={() => setNome((v) => normalizeTitleCase(v))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Regime *</label>
              <select
                value={regime}
                onChange={(e) => setRegime(e.target.value as RegimeEgresso)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {REGIMES_EGRESSO.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Profissão (FK)</label>
              <select
                value={profissaoId}
                onChange={(e) => setProfissaoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Não informada</option>
                {state.profissoes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Equipe de Trabalho (FK)
              </label>
              <select
                value={equipeTrabalhoId}
                onChange={(e) => setEquipeTrabalhoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Sem equipe fixa</option>
                {state.equipesTrabalho.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Cursos (FK) — selecionados: {cursoIds.length}/{FIELD_LIMITS.maxCursos}
            </label>
            {state.cursos.length === 0 ? (
              <div className="text-xs text-slate-500">
                Nenhum curso cadastrado em Tabelas Auxiliares.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2.5 border border-slate-200 rounded-lg bg-slate-50">
                {state.cursos.map((curso) => {
                  const checked = cursoIds.includes(curso.id);
                  return (
                    <label
                      key={curso.id}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCurso(curso.id)}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span className="truncate">
                        {curso.nome} ({curso.cargaHoraria}h)
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Obs</label>
            <textarea
              rows={2}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Salvando...' : 'Salvar Egresso'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
