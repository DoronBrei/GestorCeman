import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { clampString, formatDateBR, normalizeTitleCase } from '../lib/utils';
import {
  FIELD_LIMITS,
  SITUACOES_SERVIDOR,
  Servidor,
  SituacaoServidor,
} from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface ServidoresViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function ServidoresView({ state, onSave, onDelete }: ServidoresViewProps) {
  const [search, setSearch] = useState('');
  const [situacaoFilter, setSituacaoFilter] = useState<string>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Servidor | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [matricula, setMatricula] = useState('');
  const [nome, setNome] = useState('');
  const [qra, setQra] = useState('');
  const [equipeId, setEquipeId] = useState('');
  const [telefone, setTelefone] = useState('');
  const [unidadeId, setUnidadeId] = useState('');
  const [penalizacaoBonificacao, setPenalizacaoBonificacao] = useState('');
  const [situacao, setSituacao] = useState<SituacaoServidor>('Ativo');
  const [dataInicioSituacao, setDataInicioSituacao] = useState('');
  const [dataFimSituacao, setDataFimSituacao] = useState('');

  const equipeMap = useMemo(
    () => new Map(state.equipes.map((e) => [e.id, e.nome])),
    [state.equipes]
  );
  const unidadeMap = useMemo(
    () => new Map(state.unidades.map((u) => [u.id, u.sigla?.trim() || u.nome])),
    [state.unidades]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.servidores.filter((s) => {
      const matchesSituacao = situacaoFilter === 'todos' || s.situacao === situacaoFilter;
      const matchesQuery =
        !q ||
        s.nome.toLowerCase().includes(q) ||
        s.qra.toLowerCase().includes(q) ||
        s.matricula.toLowerCase().includes(q);
      return matchesSituacao && matchesQuery;
    });
  }, [state.servidores, search, situacaoFilter]);

  const {
    sortedItems: sortedServidores,
    sortConfig,
    requestSort,
  } = useTableSort(
    filtered,
    {
      matricula: (s) => s.matricula,
      nome: (s) => s.nome,
      equipe: (s) => equipeMap.get(s.equipeId) || '',
      telefone: (s) => s.telefone || '',
      penalizacao: (s) => s.penalizacaoBonificacao || '',
      situacao: (s) => s.situacao,
    },
    { key: 'nome', direction: 'asc' }
  );

  const openNew = () => {
    setEditing(null);
    setMatricula('');
    setNome('');
    setQra('');
    setEquipeId(state.equipes[0]?.id || '');
    setTelefone('');
    setUnidadeId(state.unidades[0]?.id || '');
    setPenalizacaoBonificacao('');
    setSituacao('Ativo');
    setDataInicioSituacao('');
    setDataFimSituacao('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (s: Servidor) => {
    setEditing(s);
    setMatricula(s.matricula);
    setNome(s.nome);
    setQra(s.qra);
    setEquipeId(s.equipeId);
    setTelefone(s.telefone || '');
    setUnidadeId(s.unidadeId);
    setPenalizacaoBonificacao(s.penalizacaoBonificacao || '');
    setSituacao(s.situacao);
    setDataInicioSituacao(s.dataInicioSituacao || '');
    setDataFimSituacao(s.dataFimSituacao || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipeId || !unidadeId) {
      setFormError('Cadastre ao menos uma Equipe e uma Unidade em Tabelas Auxiliares antes de salvar.');
      return;
    }
    const nomeNormalizado = clampString(normalizeTitleCase(nome), FIELD_LIMITS.nome);
    if (nomeNormalizado.length < 2) {
      setFormError('Informe o nome completo do servidor.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await onSave('servidores', editing?.id || null, {
        matricula: clampString(matricula, FIELD_LIMITS.matricula),
        nome: nomeNormalizado,
        qra: clampString(qra, FIELD_LIMITS.qra).toUpperCase(),
        equipeId,
        telefone: clampString(telefone, FIELD_LIMITS.telefone),
        unidadeId,
        penalizacaoBonificacao: clampString(penalizacaoBonificacao, 300),
        situacao,
        dataInicioSituacao: clampString(dataInicioSituacao, 20),
        dataFimSituacao: clampString(dataFimSituacao, 20),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao salvar servidor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cadastro de Servidores"
        subtitle="Efetivo habilitado para escalas de abono, coordenação de missões e escolta."
        action={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Servidor</span>
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, QRA ou matrícula..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSituacaoFilter('todos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              situacaoFilter === 'todos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Todos
          </button>
          {SITUACOES_SERVIDOR.map((sit) => (
            <button
              key={sit}
              type="button"
              onClick={() => setSituacaoFilter(sit)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                situacaoFilter === sit ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {sit}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum servidor encontrado"
          description="Cadastre servidores para vinculá-los aos interstícios de abono e relatórios de missão."
          actionLabel="Cadastrar Servidor"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Matrícula"
                    sortKey="matricula"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Servidor / QRA"
                    sortKey="nome"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Equipe / Unidade"
                    sortKey="equipe"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Telefone"
                    sortKey="telefone"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Penalização / Bonificação"
                    sortKey="penalizacao"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Situação / Período"
                    sortKey="situacao"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedServidores.map((s) => {
                  const tone =
                    s.situacao === 'Ativo'
                      ? 'success'
                      : s.situacao === 'Férias' || s.situacao === 'Licença'
                      ? 'warning'
                      : 'danger';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {s.matricula}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{s.nome}</div>
                        <div className="text-xs font-mono text-slate-500">QRA {s.qra}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{equipeMap.get(s.equipeId) || '—'}</div>
                        <div className="text-xs text-slate-500">{unidadeMap.get(s.unidadeId) || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {s.telefone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                        {s.penalizacaoBonificacao || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText label={s.situacao} tone={tone} />
                        {(s.dataInicioSituacao || s.dataFimSituacao) && (
                          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatDateBR(s.dataInicioSituacao)} — {formatDateBR(s.dataFimSituacao)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete('servidores', s.id)}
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
        title={editing ? 'Editar Servidor' : 'Cadastrar Servidor'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Matrícula *</label>
              <input
                type="text"
                required
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">QRA *</label>
              <input
                type="text"
                required
                value={qra}
                onChange={(e) => setQra(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Equipe (FK) *</label>
              <select
                required
                value={equipeId}
                onChange={(e) => setEquipeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Selecione...</option>
                {state.equipes.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
              <input
                type="text"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(00) 00000-0000"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unidade *</label>
              <select
                required
                value={unidadeId}
                onChange={(e) => setUnidadeId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Selecione...</option>
                {state.unidades.map((un) => (
                  <option key={un.id} value={un.id}>
                    {un.sigla?.trim() || un.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Situação *</label>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as SituacaoServidor)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {SITUACOES_SERVIDOR.map((sit) => (
                  <option key={sit} value={sit}>
                    {sit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data Início Situação
              </label>
              <input
                type="date"
                value={dataInicioSituacao}
                onChange={(e) => setDataInicioSituacao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data Fim Situação
              </label>
              <input
                type="date"
                value={dataFimSituacao}
                onChange={(e) => setDataFimSituacao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Penalização / Bonificação
            </label>
            <input
              type="text"
              value={penalizacaoBonificacao}
              onChange={(e) => setPenalizacaoBonificacao(e.target.value)}
              placeholder="Ex.: Bonificação +8h ou Penalização 1 interstício"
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
              {saving ? 'Salvando...' : 'Salvar Servidor'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
