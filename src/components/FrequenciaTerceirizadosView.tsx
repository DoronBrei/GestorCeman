import React, { useMemo, useState } from 'react';
import { Check, ClipboardList, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { clampString, formatDateBR, todayIso } from '../lib/utils';
import {
  FrequenciaTerceirizadoItem,
  FrequenciaTerceirizados,
} from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh, StarRating } from './ui/Primitives';

interface TerceirizadoDraft {
  terceirizadoId: string;
  terceirizadoNome: string;
  funcao: string;
  presente: boolean;
  avaliacao: number;
  obs: string;
}

interface FrequenciaTerceirizadosViewProps {
  state: CemanState;
  onSaveCompleta: (params: {
    intersticioId?: string;
    missaoId?: string;
    equipeTrabalhoId?: string;
    dataRegistro: string;
    obsGeral: string;
    itens: Omit<FrequenciaTerceirizadoItem, 'id' | 'createdBy'>[];
  }) => Promise<string | undefined>;
  onLoadSubcolecoes: (frequenciaId: string) => Promise<{
    itens: FrequenciaTerceirizadoItem[];
  }>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function FrequenciaTerceirizadosView({
  state,
  onSaveCompleta,
  onLoadSubcolecoes,
  onDelete,
}: FrequenciaTerceirizadosViewProps) {
  const [modoFormulario, setModoFormulario] = useState(false);

  const [intersticioId, setIntersticioId] = useState('');
  const [missaoId, setMissaoId] = useState('');
  const [equipeTrabalhoId, setEquipeTrabalhoId] = useState('');
  const [dataRegistro, setDataRegistro] = useState(todayIso());
  const [obsGeral, setObsGeral] = useState('');

  const [itensDraft, setItensDraft] = useState<TerceirizadoDraft[]>([]);
  const [searchItem, setSearchItem] = useState('');
  const [terceirizadoToAdd, setTerceirizadoToAdd] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal Detalhes
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailHeader, setDetailHeader] = useState<FrequenciaTerceirizados | null>(null);
  const [detailItens, setDetailItens] = useState<FrequenciaTerceirizadoItem[]>([]);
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
  const profissaoMap = useMemo(
    () => new Map(state.profissoes.map((p) => [p.id, p.nome])),
    [state.profissoes]
  );

  const getFuncaoTerceirizado = (terc: { profissaoId?: string; funcao: string }) =>
    (terc.profissaoId && profissaoMap.get(terc.profissaoId)) || terc.funcao || 'Colaborador';

  const itensFiltered = useMemo(() => {
    const q = searchItem.trim().toLowerCase();
    if (!q) return itensDraft;
    return itensDraft.filter(
      (i) =>
        i.terceirizadoNome.toLowerCase().includes(q) ||
        i.funcao.toLowerCase().includes(q)
    );
  }, [itensDraft, searchItem]);

  const itensDraftAccessors = useMemo(
    () => ({
      terceirizadoNome: (item: TerceirizadoDraft) => item.terceirizadoNome,
      funcao: (item: TerceirizadoDraft) => item.funcao,
      presente: (item: TerceirizadoDraft) => (item.presente ? 1 : 0),
      avaliacao: (item: TerceirizadoDraft) => item.avaliacao,
      obs: (item: TerceirizadoDraft) => item.obs,
    }),
    []
  );
  const itensDraftSort = useTableSort(itensFiltered, itensDraftAccessors);

  const freqAccessors = useMemo(
    () => ({
      data: (f: FrequenciaTerceirizados) => f.data,
      vinculo: (f: FrequenciaTerceirizados) =>
        `${f.missaoId ? missaoMap.get(f.missaoId) || '' : ''} ${
          f.equipeTrabalhoId ? eqTrabMap.get(f.equipeTrabalhoId) || '' : ''
        } ${f.intersticioId ? intMap.get(f.intersticioId) || '' : ''}`,
      totalPresentes: (f: FrequenciaTerceirizados) => f.totalPresentes,
      obsGeral: (f: FrequenciaTerceirizados) => f.obsGeral || '',
    }),
    [intMap, eqTrabMap, missaoMap]
  );
  const freqSort = useTableSort(
    state.frequenciasTerceirizados,
    freqAccessors,
    { key: 'data', direction: 'desc' }
  );

  const detailItensAccessors = useMemo(
    () => ({
      terceirizadoNome: (it: FrequenciaTerceirizadoItem) => it.terceirizadoNome,
      funcao: (it: FrequenciaTerceirizadoItem) => it.funcao,
      presente: (it: FrequenciaTerceirizadoItem) => (it.presente ? 1 : 0),
      avaliacao: (it: FrequenciaTerceirizadoItem) => it.avaliacao,
      obs: (it: FrequenciaTerceirizadoItem) => it.obs || '',
    }),
    []
  );
  const detailItensSort = useTableSort(detailItens, detailItensAccessors);

  const abrirFormulario = () => {
    setIntersticioId(state.intersticios[0]?.id || '');
    setMissaoId('');
    setEquipeTrabalhoId('');
    setDataRegistro(todayIso());
    setObsGeral('');
    setSearchItem('');
    setTerceirizadoToAdd('');
    setItensDraft(
      state.terceirizados.map((t) => ({
        terceirizadoId: t.id,
        terceirizadoNome: t.nome,
        funcao: getFuncaoTerceirizado(t),
        presente: true,
        avaliacao: 5,
        obs: '',
      }))
    );
    setFormError('');
    setModoFormulario(true);
  };

  const adicionarTerceirizadoManual = () => {
    if (!terceirizadoToAdd) return;
    if (itensDraft.some((i) => i.terceirizadoId === terceirizadoToAdd)) return;
    const terc = state.terceirizados.find((t) => t.id === terceirizadoToAdd);
    if (!terc) return;
    setItensDraft((prev) => [
      ...prev,
      {
        terceirizadoId: terc.id,
        terceirizadoNome: terc.nome,
        funcao: getFuncaoTerceirizado(terc),
        presente: true,
        avaliacao: 5,
        obs: '',
      },
    ]);
    setTerceirizadoToAdd('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itensDraft.length === 0) {
      setFormError('Inclua ao menos um terceirizado na lista de frequência.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await onSaveCompleta({
        intersticioId: intersticioId || undefined,
        missaoId: missaoId || undefined,
        equipeTrabalhoId: equipeTrabalhoId || undefined,
        dataRegistro,
        obsGeral: clampString(obsGeral, 600),
        itens: itensDraft,
      });
      setModoFormulario(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar frequência de terceirizados.');
    } finally {
      setSaving(false);
    }
  };

  const verDetalhes = async (freq: FrequenciaTerceirizados) => {
    setDetailHeader(freq);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await onLoadSubcolecoes(freq.id);
      setDetailItens(res.itens);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Frequência de Terceirizados"
        subtitle="Registro de presença diária dos colaboradores terceirizados, avaliação 5 estrelas e vínculo com frentes/missões."
        action={
          !modoFormulario ? (
            <button
              type="button"
              onClick={abrirFormulario}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nova Chamada de Terceirizados</span>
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

          {/* Bloco 1: Dados da Chamada e Vínculos */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              01. Dados da Chamada e Vínculos
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Equipe de Trabalho (opcional)
                </label>
                <select
                  value={equipeTrabalhoId}
                  onChange={(e) => setEquipeTrabalhoId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Sem equipe específica</option>
                  {state.equipesTrabalho.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interstício (opcional)
                </label>
                <select
                  value={intersticioId}
                  onChange={(e) => setIntersticioId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Sem vínculo direto</option>
                  {state.intersticios.map((int) => (
                    <option key={int.id} value={int.id}>
                      {int.nome}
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
                placeholder="Anotações sobre o expediente ou atuação dos terceirizados..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Bloco 2: Frequência e Avaliação (5 Estrelas) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  02. Frequência e Avaliação de Terceirizados (5 Estrelas)
                </h2>
                <p className="text-xs text-slate-500">
                  Presentes: {itensDraft.filter((i) => i.presente).length} de {itensDraft.length}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchItem}
                    onChange={(e) => setSearchItem(e.target.value)}
                    placeholder="Filtrar lista..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <select
                  value={terceirizadoToAdd}
                  onChange={(e) => setTerceirizadoToAdd(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Incluir terceirizado avulso...</option>
                  {state.terceirizados
                    .filter((t) => !itensDraft.some((d) => d.terceirizadoId === t.id))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome} ({getFuncaoTerceirizado(t)})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={adicionarTerceirizadoManual}
                  disabled={!terceirizadoToAdd}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap disabled:opacity-50"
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
                      label="Colaborador"
                      sortKey="terceirizadoNome"
                      sortConfig={itensDraftSort.sortConfig}
                      onSort={itensDraftSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Função"
                      sortKey="funcao"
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
                    <tr key={item.terceirizadoId}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {item.terceirizadoNome}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {item.funcao}
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setItensDraft((prev) =>
                              prev.map((row) =>
                                row.terceirizadoId === item.terceirizadoId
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
                                row.terceirizadoId === item.terceirizadoId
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
                                row.terceirizadoId === item.terceirizadoId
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
                              prev.filter((row) => row.terceirizadoId !== item.terceirizadoId)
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
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                        Nenhum terceirizado cadastrado. Cadastre colaboradores em Cadastros &gt; Terceirizados.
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
              <ClipboardList className="w-4 h-4" />
              <span>{saving ? 'Salvando Frequência...' : 'Salvar Frequência de Terceirizados'}</span>
            </button>
          </div>
        </form>
      ) : state.frequenciasTerceirizados.length === 0 ? (
        <EmptyState
          title="Nenhuma chamada de terceirizados registrada"
          description="Registre a frequência diária dos colaboradores terceirizados com avaliação de desempenho e vínculo com missões."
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
                    label="Missão / Equipe / Interstício"
                    sortKey="vinculo"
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
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-medium text-slate-900">
                        {f.missaoId ? missaoMap.get(f.missaoId) || f.missaoId : 'Chamada Geral'}
                      </div>
                      {(f.equipeTrabalhoId || f.intersticioId) && (
                        <div className="text-slate-500 mt-0.5">
                          {[
                            f.equipeTrabalhoId ? eqTrabMap.get(f.equipeTrabalhoId) : null,
                            f.intersticioId ? intMap.get(f.intersticioId) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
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
                        onClick={() => onDelete('frequenciasTerceirizados', f.id)}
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

      {/* Modal Detalhes da Frequência de Terceirizados */}
      <Modal
        open={detailOpen}
        title={`Frequência de Terceirizados — ${formatDateBR(detailHeader?.data)}`}
        onClose={() => setDetailOpen(false)}
        maxWidth="max-w-3xl"
      >
        {detailLoading ? (
          <div className="py-8 text-center text-sm text-slate-500">Carregando detalhes...</div>
        ) : (
          <div className="space-y-6">
            <div className="text-xs text-slate-600 space-y-1">
              {detailHeader?.missaoId && (
                <div>
                  <span className="font-semibold">Missão:</span>{' '}
                  {missaoMap.get(detailHeader.missaoId) || detailHeader.missaoId}
                </div>
              )}
              {detailHeader?.equipeTrabalhoId && (
                <div>
                  <span className="font-semibold">Equipe de Trabalho:</span>{' '}
                  {eqTrabMap.get(detailHeader.equipeTrabalhoId) || detailHeader.equipeTrabalhoId}
                </div>
              )}
              {detailHeader?.intersticioId && (
                <div>
                  <span className="font-semibold">Interstício:</span>{' '}
                  {intMap.get(detailHeader.intersticioId) || detailHeader.intersticioId}
                </div>
              )}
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
                        label="Colaborador"
                        sortKey="terceirizadoNome"
                        sortConfig={detailItensSort.sortConfig}
                        onSort={detailItensSort.toggleSort}
                        className="px-3 py-2"
                      />
                      <SortableTh
                        label="Função"
                        sortKey="funcao"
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
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {it.terceirizadoNome}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{it.funcao}</td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              it.presente
                                ? 'text-emerald-700 font-semibold'
                                : 'text-rose-700 font-semibold'
                            }
                          >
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
          </div>
        )}
      </Modal>
    </div>
  );
}
