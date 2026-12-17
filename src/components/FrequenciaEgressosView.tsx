import React, { useMemo, useState } from 'react';
import { Check, ClipboardCheck, Eye, Plus, Trash2 } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { clampString, formatDateBR, todayIso } from '../lib/utils';
import {
  CONDICOES_MATERIAL,
  ConferenciaMaterialItem,
  CondicaoMaterial,
  FrequenciaEgressoItem,
  FrequenciaEgressos,
} from '../types/ceman';
import { useTableSort } from '../lib/tableSort';
import { EmptyState, Modal, SectionHeader, SortableTh, StarRating } from './ui/Primitives';

interface EgressoDraft {
  egressoId: string;
  egressoNome: string;
  presente: boolean;
  avaliacao: number;
  obs: string;
}

interface MaterialDraft {
  materialId: string;
  tombo: string;
  nomeAbreviado: string;
  quantidade: number;
  condicao: CondicaoMaterial;
  conferido: boolean;
  obs: string;
}

interface FrequenciaEgressosViewProps {
  state: CemanState;
  onSaveCompleta: (params: {
    intersticioId: string;
    missaoId?: string;
    equipeTrabalhoId?: string;
    dataRegistro: string;
    obsGeral: string;
    itens: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[];
    conferencias: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[];
  }) => Promise<string | undefined>;
  onLoadSubcolecoes: (frequenciaId: string) => Promise<{
    itens: FrequenciaEgressoItem[];
    conferencias: ConferenciaMaterialItem[];
  }>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function FrequenciaEgressosView({
  state,
  onSaveCompleta,
  onLoadSubcolecoes,
  onDelete,
}: FrequenciaEgressosViewProps) {
  const [modoFormulario, setModoFormulario] = useState(false);

  const [intersticioId, setIntersticioId] = useState(state.intersticios[0]?.id || '');
  const [missaoId, setMissaoId] = useState('');
  const [equipeTrabalhoId, setEquipeTrabalhoId] = useState('');
  const [dataRegistro, setDataRegistro] = useState(todayIso());
  const [obsGeral, setObsGeral] = useState('');

  const [itensDraft, setItensDraft] = useState<EgressoDraft[]>([]);
  const [egressoToAdd, setEgressoToAdd] = useState('');

  const [matDrafts, setMatDrafts] = useState<MaterialDraft[]>([]);
  const [matToAdd, setMatToAdd] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal Detalhes
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailHeader, setDetailHeader] = useState<FrequenciaEgressos | null>(null);
  const [detailItens, setDetailItens] = useState<FrequenciaEgressoItem[]>([]);
  const [detailConfs, setDetailConfs] = useState<ConferenciaMaterialItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const intMap = useMemo(
    () => new Map(state.intersticios.map((i) => [i.id, i.nome])),
    [state.intersticios]
  );
  const missaoMap = useMemo(
    () => new Map(state.missoes.map((m) => [m.id, m.titulo])),
    [state.missoes]
  );
  const eqTrabMap = useMemo(
    () => new Map(state.equipesTrabalho.map((et) => [et.id, et.nome])),
    [state.equipesTrabalho]
  );

  const itensDraftAccessors = useMemo(
    () => ({
      egressoNome: (item: EgressoDraft) => item.egressoNome,
      presente: (item: EgressoDraft) => (item.presente ? 1 : 0),
      avaliacao: (item: EgressoDraft) => item.avaliacao,
      obs: (item: EgressoDraft) => item.obs,
    }),
    []
  );
  const itensDraftSort = useTableSort(itensDraft, itensDraftAccessors);

  const matDraftsAccessors = useMemo(
    () => ({
      nomeAbreviado: (m: MaterialDraft) => `${m.nomeAbreviado} ${m.tombo || ''}`,
      quantidade: (m: MaterialDraft) => m.quantidade,
      condicao: (m: MaterialDraft) => m.condicao,
      conferido: (m: MaterialDraft) => (m.conferido ? 1 : 0),
      obs: (m: MaterialDraft) => m.obs,
    }),
    []
  );
  const matDraftsSort = useTableSort(matDrafts, matDraftsAccessors);

  const freqAccessors = useMemo(
    () => ({
      data: (f: FrequenciaEgressos) => f.data,
      intersticio: (f: FrequenciaEgressos) => intMap.get(f.intersticioId) || f.intersticioId,
      equipeMissao: (f: FrequenciaEgressos) =>
        `${f.equipeTrabalhoId ? eqTrabMap.get(f.equipeTrabalhoId) || '' : 'Todas as equipes'} ${
          f.missaoId ? missaoMap.get(f.missaoId) || f.missaoId : ''
        }`,
      totalPresentes: (f: FrequenciaEgressos) => f.totalPresentes,
      obsGeral: (f: FrequenciaEgressos) => f.obsGeral || '',
    }),
    [intMap, eqTrabMap, missaoMap]
  );
  const freqSort = useTableSort(state.frequencias, freqAccessors);

  const detailItensAccessors = useMemo(
    () => ({
      egressoNome: (it: FrequenciaEgressoItem) => it.egressoNome,
      presente: (it: FrequenciaEgressoItem) => (it.presente ? 1 : 0),
      avaliacao: (it: FrequenciaEgressoItem) => it.avaliacao,
      obs: (it: FrequenciaEgressoItem) => it.obs || '',
    }),
    []
  );
  const detailItensSort = useTableSort(detailItens, detailItensAccessors);

  const detailConfsAccessors = useMemo(
    () => ({
      nomeAbreviado: (c: ConferenciaMaterialItem) => `${c.nomeAbreviado} ${c.tombo || ''}`,
      quantidade: (c: ConferenciaMaterialItem) => c.quantidade,
      condicao: (c: ConferenciaMaterialItem) => c.condicao,
      conferido: (c: ConferenciaMaterialItem) => (c.conferido ? 1 : 0),
      obs: (c: ConferenciaMaterialItem) => c.obs || '',
    }),
    []
  );
  const detailConfsSort = useTableSort(detailConfs, detailConfsAccessors);

  const abrirFormulario = () => {
    setIntersticioId(state.intersticios[0]?.id || '');
    setMissaoId('');
    setEquipeTrabalhoId('');
    setDataRegistro(todayIso());
    setObsGeral('');
    setItensDraft(
      state.egressos.map((eg) => ({
        egressoId: eg.id,
        egressoNome: eg.nome,
        presente: true,
        avaliacao: 5,
        obs: '',
      }))
    );
    setMatDrafts([]);
    setFormError('');
    setModoFormulario(true);
  };

  const filtrarPorEquipeTrabalho = (eqId: string) => {
    setEquipeTrabalhoId(eqId);
    const lista = eqId
      ? state.egressos.filter((e) => e.equipeTrabalhoId === eqId)
      : state.egressos;
    setItensDraft(
      lista.map((eg) => ({
        egressoId: eg.id,
        egressoNome: eg.nome,
        presente: true,
        avaliacao: 5,
        obs: '',
      }))
    );
  };

  const adicionarEgressoManual = () => {
    if (!egressoToAdd) return;
    if (itensDraft.some((i) => i.egressoId === egressoToAdd)) return;
    const eg = state.egressos.find((e) => e.id === egressoToAdd);
    if (!eg) return;
    setItensDraft((prev) => [
      ...prev,
      {
        egressoId: eg.id,
        egressoNome: eg.nome,
        presente: true,
        avaliacao: 5,
        obs: '',
      },
    ]);
    setEgressoToAdd('');
  };

  const adicionarMaterialConferencia = () => {
    if (!matToAdd) return;
    const mat = state.materiais.find((m) => m.id === matToAdd);
    if (!mat) return;
    setMatDrafts((prev) => [
      ...prev,
      {
        materialId: mat.id,
        tombo: mat.tombo || '',
        nomeAbreviado: mat.nomeAbreviado,
        quantidade: 1,
        condicao: mat.condicao,
        conferido: true,
        obs: '',
      },
    ]);
    setMatToAdd('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intersticioId) {
      setFormError('Selecione um interstício antes de registrar a frequência.');
      return;
    }
    if (itensDraft.length === 0) {
      setFormError('Inclua ao menos um egresso na lista de frequência.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await onSaveCompleta({
        intersticioId,
        missaoId: missaoId || undefined,
        equipeTrabalhoId: equipeTrabalhoId || undefined,
        dataRegistro,
        obsGeral: clampString(obsGeral, 600),
        itens: itensDraft,
        conferencias: matDrafts,
      });
      setModoFormulario(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar frequência.');
    } finally {
      setSaving(false);
    }
  };

  const verDetalhes = async (freq: FrequenciaEgressos) => {
    setDetailHeader(freq);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await onLoadSubcolecoes(freq.id);
      setDetailItens(res.itens);
      setDetailConfs(res.conferencias);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Frequência de Egressos e Conferência de Material"
        subtitle="Registro de presença por interstício, avaliação 5 estrelas e conferência sequencial de materiais."
        action={
          !modoFormulario ? (
            <button
              type="button"
              onClick={abrirFormulario}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Chamada de Frequência</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setModoFormulario(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              Voltar à Lista
            </button>
          )
        }
      />

      {modoFormulario ? (
        <form onSubmit={handleSubmit} className="space-y-6">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          {/* Bloco 1: Dados do Interstício e Frente */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              01. Dados do Interstício e Equipe
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interstício *
                </label>
                <select
                  required
                  value={intersticioId}
                  onChange={(e) => setIntersticioId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Selecione...</option>
                  {state.intersticios.map((int) => (
                    <option key={int.id} value={int.id}>
                      {int.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                <input
                  type="date"
                  required
                  value={dataRegistro}
                  onChange={(e) => setDataRegistro(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Equipe de Trabalho (Filtro)
                </label>
                <select
                  value={equipeTrabalhoId}
                  onChange={(e) => filtrarPorEquipeTrabalho(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Todos os egressos</option>
                  {state.equipesTrabalho.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Missão Vinculada (opcional)
                </label>
                <select
                  value={missaoId}
                  onChange={(e) => setMissaoId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Sem vínculo direto</option>
                  {state.missoes.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.titulo}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observações Gerais
              </label>
              <input
                type="text"
                value={obsGeral}
                onChange={(e) => setObsGeral(e.target.value)}
                placeholder="Anotações sobre o turno ou frente de trabalho..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Bloco 2: Frequência e Avaliação (5 Estrelas) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  02. Frequência e Avaliação de Egressos (5 Estrelas)
                </h2>
                <p className="text-xs text-slate-500">
                  Presentes: {itensDraft.filter((i) => i.presente).length} de {itensDraft.length}
                </p>
              </div>
              <div className="flex gap-2">
                <select
                  value={egressoToAdd}
                  onChange={(e) => setEgressoToAdd(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Incluir egresso avulso...</option>
                  {state.egressos.map((eg) => (
                    <option key={eg.id} value={eg.id}>
                      {eg.nome}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={adicionarEgressoManual}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  Adicionar
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Egresso"
                      sortKey="egressoNome"
                      sortConfig={itensDraftSort.sortConfig}
                      onSort={itensDraftSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Frequência"
                      sortKey="presente"
                      sortConfig={itensDraftSort.sortConfig}
                      onSort={itensDraftSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Avaliação (5 Estrelas)"
                      sortKey="avaliacao"
                      sortConfig={itensDraftSort.sortConfig}
                      onSort={itensDraftSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Obs"
                      sortKey="obs"
                      sortConfig={itensDraftSort.sortConfig}
                      onSort={itensDraftSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <th className="px-4 py-2.5 font-medium text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {itensDraftSort.sortedItems.map((item) => (
                    <tr key={item.egressoId}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {item.egressoNome}
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setItensDraft((prev) =>
                              prev.map((row) =>
                                row.egressoId === item.egressoId
                                  ? { ...row, presente: !row.presente }
                                  : row
                              )
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            item.presente
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {item.presente && <Check className="w-3.5 h-3.5" />}
                          <span>{item.presente ? 'Presente' : 'Falta'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        <StarRating
                          value={item.avaliacao}
                          onChange={(rating) =>
                            setItensDraft((prev) =>
                              prev.map((row) =>
                                row.egressoId === item.egressoId
                                  ? { ...row, avaliacao: rating }
                                  : row
                              )
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={item.obs}
                          onChange={(e) =>
                            setItensDraft((prev) =>
                              prev.map((row) =>
                                row.egressoId === item.egressoId
                                  ? { ...row, obs: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Observação..."
                          className="w-full min-w-[160px] px-2.5 py-1 text-xs border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setItensDraft((prev) =>
                              prev.filter((row) => row.egressoId !== item.egressoId)
                            )
                          }
                          className="p-1 text-slate-400 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {itensDraft.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                        Nenhum egresso listado. Cadastre egressos ou selecione uma equipe acima.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bloco 3: Continuação do Formulário — Conferência de Material */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  03. Conferência de Material (Continuação do Formulário)
                </h2>
                <p className="text-xs text-slate-500">
                  Checklist de ferramentas e equipamentos conferidos ao término da atividade.
                </p>
              </div>
              <div className="flex gap-2">
                <select
                  value={matToAdd}
                  onChange={(e) => setMatToAdd(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-xs"
                >
                  <option value="">Selecionar material do almoxarifado...</option>
                  {state.materiais.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.tombo ? `[${m.tombo}] ` : ''}
                      {m.nomeAbreviado}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={adicionarMaterialConferencia}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                >
                  Incluir Item
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Material / Tombo"
                      sortKey="nomeAbreviado"
                      sortConfig={matDraftsSort.sortConfig}
                      onSort={matDraftsSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Qtd"
                      sortKey="quantidade"
                      sortConfig={matDraftsSort.sortConfig}
                      onSort={matDraftsSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Condição na Conferência"
                      sortKey="condicao"
                      sortConfig={matDraftsSort.sortConfig}
                      onSort={matDraftsSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Conferido"
                      sortKey="conferido"
                      sortConfig={matDraftsSort.sortConfig}
                      onSort={matDraftsSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Obs"
                      sortKey="obs"
                      sortConfig={matDraftsSort.sortConfig}
                      onSort={matDraftsSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <th className="px-4 py-2.5 font-medium text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {matDraftsSort.sortedItems.map((m, idx) => (
                    <tr key={`${m.materialId}_${idx}`}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{m.nomeAbreviado}</div>
                        {m.tombo && (
                          <div className="text-xs font-mono text-slate-500">{m.tombo}</div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min={1}
                          value={m.quantidade}
                          onChange={(e) =>
                            setMatDrafts((prev) =>
                              prev.map((row) =>
                                row === m
                                  ? { ...row, quantidade: Math.max(1, Number(e.target.value) || 1) }
                                  : row
                              )
                            )
                          }
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={m.condicao}
                          onChange={(e) =>
                            setMatDrafts((prev) =>
                              prev.map((row) =>
                                row === m
                                  ? { ...row, condicao: e.target.value as CondicaoMaterial }
                                  : row
                              )
                            )
                          }
                          className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          {CONDICOES_MATERIAL.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.conferido}
                            onChange={(e) =>
                              setMatDrafts((prev) =>
                                prev.map((row) =>
                                  row === m ? { ...row, conferido: e.target.checked } : row
                                )
                              )
                            }
                            className="rounded border-slate-300 text-emerald-700"
                          />
                          <span>OK</span>
                        </label>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={m.obs}
                          onChange={(e) =>
                            setMatDrafts((prev) =>
                              prev.map((row) =>
                                row === m ? { ...row, obs: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Observação..."
                          className="w-full min-w-[140px] px-2.5 py-1 text-xs border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setMatDrafts((prev) => prev.filter((row) => row !== m))
                          }
                          className="p-1 text-slate-400 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {matDrafts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                        Nenhum material adicionado para conferência (opcional).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModoFormulario(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>{saving ? 'Salvando Frequência...' : 'Salvar Frequência e Conferência'}</span>
            </button>
          </div>
        </form>
      ) : state.frequencias.length === 0 ? (
        <EmptyState
          title="Nenhuma chamada de frequência registrada"
          description="Registre a frequência diária dos egressos vinculada a um interstício, com avaliação de desempenho e conferência de material."
          actionLabel="Registrar Primeira Frequência"
          onAction={abrirFormulario}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Data"
                    sortKey="data"
                    sortConfig={freqSort.sortConfig}
                    onSort={freqSort.toggleSort}
                  />
                  <SortableTh
                    label="Interstício"
                    sortKey="intersticio"
                    sortConfig={freqSort.sortConfig}
                    onSort={freqSort.toggleSort}
                  />
                  <SortableTh
                    label="Equipe / Missão"
                    sortKey="equipeMissao"
                    sortConfig={freqSort.sortConfig}
                    onSort={freqSort.toggleSort}
                  />
                  <SortableTh
                    label="Presentes"
                    sortKey="totalPresentes"
                    sortConfig={freqSort.sortConfig}
                    onSort={freqSort.toggleSort}
                    align="right"
                  />
                  <SortableTh
                    label="Observação Geral"
                    sortKey="obsGeral"
                    sortConfig={freqSort.sortConfig}
                    onSort={freqSort.toggleSort}
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {freqSort.sortedItems.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateBR(f.data)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {intMap.get(f.intersticioId) || f.intersticioId}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>
                        {f.equipeTrabalhoId ? eqTrabMap.get(f.equipeTrabalhoId) : 'Todas as equipes'}
                      </div>
                      {f.missaoId && (
                        <div className="text-slate-500">
                          Missão: {missaoMap.get(f.missaoId) || f.missaoId}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {f.totalPresentes}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                      {f.obsGeral || '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => verDetalhes(f)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md mr-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Visualizar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete('frequenciasEgressos', f.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md"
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

      {/* Modal Detalhes da Frequência */}
      <Modal
        open={detailOpen}
        title={`Registro de Frequência — ${formatDateBR(detailHeader?.data)}`}
        onClose={() => setDetailOpen(false)}
        maxWidth="max-w-3xl"
      >
        {detailLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Carregando detalhes...</div>
        ) : (
          <div className="space-y-6">
            <div className="text-xs text-slate-600 space-y-1">
              <div>
                <span className="font-semibold">Interstício:</span>{' '}
                {detailHeader ? intMap.get(detailHeader.intersticioId) || detailHeader.intersticioId : ''}
              </div>
              {detailHeader?.obsGeral && (
                <div>
                  <span className="font-semibold">Observações:</span> {detailHeader.obsGeral}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-700">Frequência e Avaliação</h3>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <SortableTh
                        label="Egresso"
                        sortKey="egressoNome"
                        sortConfig={detailItensSort.sortConfig}
                        onSort={detailItensSort.toggleSort}
                        className="px-3 py-2"
                      />
                      <SortableTh
                        label="Presença"
                        sortKey="presente"
                        sortConfig={detailItensSort.sortConfig}
                        onSort={detailItensSort.toggleSort}
                        className="px-3 py-2"
                      />
                      <SortableTh
                        label="Avaliação"
                        sortKey="avaliacao"
                        sortConfig={detailItensSort.sortConfig}
                        onSort={detailItensSort.toggleSort}
                        className="px-3 py-2"
                      />
                      <SortableTh
                        label="Obs"
                        sortKey="obs"
                        sortConfig={detailItensSort.sortConfig}
                        onSort={detailItensSort.toggleSort}
                        className="px-3 py-2"
                      />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailItensSort.sortedItems.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{it.egressoNome}</td>
                        <td className="px-3 py-2">
                          <span className={it.presente ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                            {it.presente ? 'Presente' : 'Falta'}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <StarRating value={it.avaliacao} readOnly />
                        </td>
                        <td className="px-3 py-2 text-slate-600">{it.obs || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-700">Conferência de Material</h3>
              {detailConfs.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhum material vinculado nesta chamada.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <SortableTh
                          label="Material"
                          sortKey="nomeAbreviado"
                          sortConfig={detailConfsSort.sortConfig}
                          onSort={detailConfsSort.toggleSort}
                          className="px-3 py-2"
                        />
                        <SortableTh
                          label="Qtd"
                          sortKey="quantidade"
                          sortConfig={detailConfsSort.sortConfig}
                          onSort={detailConfsSort.toggleSort}
                          align="right"
                          className="px-3 py-2"
                        />
                        <SortableTh
                          label="Condição"
                          sortKey="condicao"
                          sortConfig={detailConfsSort.sortConfig}
                          onSort={detailConfsSort.toggleSort}
                          className="px-3 py-2"
                        />
                        <SortableTh
                          label="Conferido"
                          sortKey="conferido"
                          sortConfig={detailConfsSort.sortConfig}
                          onSort={detailConfsSort.toggleSort}
                          className="px-3 py-2"
                        />
                        <SortableTh
                          label="Obs"
                          sortKey="obs"
                          sortConfig={detailConfsSort.sortConfig}
                          onSort={detailConfsSort.toggleSort}
                          className="px-3 py-2"
                        />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailConfsSort.sortedItems.map((c) => (
                        <tr key={c.id}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {c.nomeAbreviado} {c.tombo ? `(${c.tombo})` : ''}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {c.quantidade}
                          </td>
                          <td className="px-3 py-2">{c.condicao}</td>
                          <td className="px-3 py-2">{c.conferido ? 'Conferido' : 'Pendente'}</td>
                          <td className="px-3 py-2 text-slate-600">{c.obs || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
