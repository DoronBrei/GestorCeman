import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { clampString, normalizeTitleCase } from '../lib/utils';
import { FIELD_LIMITS, Terceirizado } from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh } from './ui/Primitives';

interface TerceirizadosViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function TerceirizadosView({ state, onSave, onDelete }: TerceirizadosViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Terceirizado | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [profissaoId, setProfissaoId] = useState('');
  const [legacyFuncao, setLegacyFuncao] = useState('');
  const [obs, setObs] = useState('');

  const profMap = useMemo(
    () => new Map(state.profissoes.map((p) => [p.id, p.nome])),
    [state.profissoes]
  );

  const resolveFuncao = (t: Terceirizado) =>
    (t.profissaoId ? profMap.get(t.profissaoId) : undefined) || t.funcao || '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.terceirizados.filter(
      (t) =>
        !q ||
        t.nome.toLowerCase().includes(q) ||
        t.cpf.toLowerCase().includes(q) ||
        resolveFuncao(t).toLowerCase().includes(q)
    );
  }, [state.terceirizados, search, profMap]);

  const {
    sortedItems: sortedTerceirizados,
    sortConfig,
    requestSort,
  } = useTableSort(
    filtered,
    {
      cpf: (t) => t.cpf,
      nome: (t) => t.nome,
      funcao: (t) => resolveFuncao(t),
      obs: (t) => t.obs || '',
    },
    { key: 'nome', direction: 'asc' }
  );

  const openNew = () => {
    setEditing(null);
    setCpf('');
    setNome('');
    setProfissaoId(state.profissoes[0]?.id || '');
    setLegacyFuncao('');
    setObs('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (t: Terceirizado) => {
    setEditing(t);
    setCpf(t.cpf);
    setNome(t.nome);
    const matchedProf =
      (t.profissaoId && state.profissoes.find((p) => p.id === t.profissaoId)) ||
      state.profissoes.find(
        (p) => p.nome.toLowerCase() === (t.funcao || '').trim().toLowerCase()
      );
    if (matchedProf) {
      setProfissaoId(matchedProf.id);
      setLegacyFuncao('');
    } else if (t.funcao?.trim()) {
      setProfissaoId('__legacy__');
      setLegacyFuncao(t.funcao.trim());
    } else {
      setProfissaoId(state.profissoes[0]?.id || '');
      setLegacyFuncao('');
    }
    setObs(t.obs || '');
    setFormError('');
    setModalOpen(true);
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
      setFormError('Informe o nome completo do terceirizado.');
      return;
    }
    const selectedProf = state.profissoes.find((p) => p.id === profissaoId);
    const funcaoResolved = selectedProf
      ? selectedProf.nome
      : profissaoId === '__legacy__'
      ? legacyFuncao
      : '';
    if (!funcaoResolved.trim()) {
      setFormError('Selecione uma função cadastrada na tabela de Profissões.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await onSave('terceirizados', editing?.id || null, {
        cpf: cpfClean,
        nome: nomeNormalizado,
        profissaoId: selectedProf ? selectedProf.id : '',
        funcao: clampString(normalizeTitleCase(funcaoResolved), FIELD_LIMITS.funcao),
        obs: clampString(obs, FIELD_LIMITS.obs),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao salvar terceirizado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Cadastro de Terceirizados"
        subtitle="Encarregados e colaboradores técnicos terceirizados vinculados às frentes do CEMAN."
        action={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Terceirizado</span>
          </button>
        }
      />

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Buscar por nome, CPF ou função..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum terceirizado cadastrado"
          description="Cadastre encarregados ou auxiliares terceirizados para escalá-los em missões."
          actionLabel="Cadastrar Terceirizado"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh label="CPF" sortKey="cpf" sortConfig={sortConfig} onSort={requestSort} />
                  <SortableTh label="Nome" sortKey="nome" sortConfig={sortConfig} onSort={requestSort} />
                  <SortableTh
                    label="Função"
                    sortKey="funcao"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Observações"
                    sortKey="obs"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedTerceirizados.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {t.cpf}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{t.nome}</td>
                    <td className="px-4 py-3 text-slate-700">{resolveFuncao(t) || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-md">{t.obs || '—'}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete('terceirizados', t.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md ml-1"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Editar Terceirizado' : 'Cadastrar Terceirizado'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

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
            <label className="block text-xs font-medium text-slate-700 mb-1">Função *</label>
            <select
              required
              value={profissaoId}
              onChange={(e) => setProfissaoId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">Selecione uma profissão...</option>
              {legacyFuncao &&
                !state.profissoes.some(
                  (p) => p.nome.toLowerCase() === legacyFuncao.toLowerCase()
                ) && (
                  <option value="__legacy__">{legacyFuncao} (registro anterior)</option>
                )}
              {state.profissoes.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.nome}
                  {prof.area ? ` · ${prof.area}` : ''}
                </option>
              ))}
            </select>
            {state.profissoes.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">
                Cadastre profissões em Tabelas Auxiliares &gt; Profissões para selecioná-las aqui.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Obs</label>
            <textarea
              rows={3}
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
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
