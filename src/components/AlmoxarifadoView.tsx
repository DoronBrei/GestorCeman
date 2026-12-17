import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Search, Trash2, Wand2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { CemanState } from '../hooks/useCemanData';
import {
  clampString,
  formatDateBR,
  generateNextTombo,
  getDisponiveis,
  normalizeTitleCase,
  todayIso,
} from '../lib/utils';
import {
  CATEGORIAS_MATERIAL,
  CONDICOES_MATERIAL,
  CategoriaMaterial,
  CondicaoMaterial,
  FIELD_LIMITS,
  Material,
  TIPOS_MOVIMENTACAO,
  TipoMovimentacaoEstoque,
} from '../types/ceman';
import { useTableSort } from '../lib/tableSort';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface AlmoxarifadoViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
  onMovimentar: (params: {
    material: Material;
    tipoMovimentacao: TipoMovimentacaoEstoque;
    quantidade: number;
    novaCondicao?: CondicaoMaterial;
    motivo: string;
    missaoId?: string;
    responsavelNome: string;
    dataMovimentacao: string;
  }) => Promise<void>;
}

export function AlmoxarifadoView({
  state,
  onSave,
  onDelete,
  onMovimentar,
}: AlmoxarifadoViewProps) {
  const { user, profile } = useAuth();
  const [viewMode, setViewMode] = useState<'estoque' | 'movimentacoes'>('estoque');
  const [catFilter, setCatFilter] = useState<'todas' | CategoriaMaterial>('todas');
  const [search, setSearch] = useState('');

  // Modal Cadastro/Edição Material
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [editingMat, setEditingMat] = useState<Material | null>(null);
  const [categoria, setCategoria] = useState<CategoriaMaterial>('controlado');
  const [tombo, setTombo] = useState('');
  const [nomeAbreviado, setNomeAbreviado] = useState('');
  const [descricao, setDescricao] = useState('');
  const [estoqueTotal, setEstoqueTotal] = useState('1');
  const [condicao, setCondicao] = useState<CondicaoMaterial>('Disponível');
  const [matSaving, setMatSaving] = useState(false);
  const [matError, setMatError] = useState('');

  // Modal Movimentação Motivada
  const [movModalOpen, setMovModalOpen] = useState(false);
  const [selectedMat, setSelectedMat] = useState<Material | null>(null);
  const [tipoMov, setTipoMov] = useState<TipoMovimentacaoEstoque>('saida_emprestimo');
  const [qtdMov, setQtdMov] = useState('1');
  const [novaCondicao, setNovaCondicao] = useState<CondicaoMaterial>('Danificado');
  const [motivo, setMotivo] = useState('');
  const [missaoIdMov, setMissaoIdMov] = useState('');
  const [responsavelNome, setResponsavelNome] = useState('');
  const [dataMov, setDataMov] = useState(todayIso());
  const [movSaving, setMovSaving] = useState(false);
  const [movError, setMovError] = useState('');

  const filteredMateriais = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.materiais.filter((m) => {
      const catOk = catFilter === 'todas' || m.categoria === catFilter;
      const qOk =
        !q ||
        m.nomeAbreviado.toLowerCase().includes(q) ||
        (m.tombo || '').toLowerCase().includes(q) ||
        (m.descricao || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [state.materiais, catFilter, search]);

  const totals = useMemo(() => {
    return filteredMateriais.reduce(
      (acc, m) => {
        acc.total += m.estoqueTotal;
        acc.emUso += m.qtdEmUso;
        acc.danificados += m.qtdDanificados;
        acc.disponiveis += getDisponiveis(m);
        return acc;
      },
      { total: 0, emUso: 0, danificados: 0, disponiveis: 0 }
    );
  }, [filteredMateriais]);

  const missaoMap = useMemo(
    () => new Map(state.missoes.map((m) => [m.id, m.titulo])),
    [state.missoes]
  );

  const filteredMovimentacoes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.movimentacoes.filter(
      (mov) =>
        !q ||
        mov.materialNome.toLowerCase().includes(q) ||
        mov.motivo.toLowerCase().includes(q)
    );
  }, [state.movimentacoes, search]);

  const categoriaLabel = (cat: CategoriaMaterial) =>
    CATEGORIAS_MATERIAL.find((c) => c.value === cat)?.label || cat;

  const tipoMovLabel = (tipo: TipoMovimentacaoEstoque) =>
    TIPOS_MOVIMENTACAO.find((t) => t.value === tipo)?.label || tipo;

  const matAccessors = useMemo(
    () => ({
      tombo: (m: Material) => `${m.tombo || ''} ${categoriaLabel(m.categoria)}`,
      nome: (m: Material) => m.nomeAbreviado,
      total: (m: Material) => m.estoqueTotal,
      emUso: (m: Material) => m.qtdEmUso,
      danificados: (m: Material) => m.qtdDanificados,
      disponiveis: (m: Material) => getDisponiveis(m),
      condicao: (m: Material) => m.condicao,
    }),
    []
  );
  const matSort = useTableSort(filteredMateriais, matAccessors);

  const movAccessors = useMemo(
    () => ({
      data: (mov: typeof state.movimentacoes[number]) => mov.dataMovimentacao,
      material: (mov: typeof state.movimentacoes[number]) => mov.materialNome,
      tipo: (mov: typeof state.movimentacoes[number]) => tipoMovLabel(mov.tipoMovimentacao),
      quantidade: (mov: typeof state.movimentacoes[number]) => mov.quantidade,
      condicao: (mov: typeof state.movimentacoes[number]) => `${mov.condicaoAnterior} ${mov.condicaoNova}`,
      motivo: (mov: typeof state.movimentacoes[number]) => mov.motivo,
      responsavel: (mov: typeof state.movimentacoes[number]) =>
        `${mov.responsavelNome} ${mov.missaoId ? missaoMap.get(mov.missaoId) || mov.missaoId : ''}`,
    }),
    [missaoMap]
  );
  const movSort = useTableSort(filteredMovimentacoes, movAccessors);

  const openNewMaterial = () => {
    setEditingMat(null);
    const defaultCat: CategoriaMaterial =
      catFilter === 'todas' ? 'controlado' : catFilter;
    setCategoria(defaultCat);
    setTombo(defaultCat === 'controlado' ? generateNextTombo(state.materiais) : '');
    setNomeAbreviado('');
    setDescricao('');
    setEstoqueTotal(defaultCat === 'controlado' ? '1' : '10');
    setCondicao('Disponível');
    setMatError('');
    setMatModalOpen(true);
  };

  const openEditMaterial = (m: Material) => {
    setEditingMat(m);
    setCategoria(m.categoria);
    setTombo(m.tombo || '');
    setNomeAbreviado(m.nomeAbreviado);
    setDescricao(m.descricao || '');
    setEstoqueTotal(String(m.estoqueTotal));
    setCondicao(m.condicao);
    setMatError('');
    setMatModalOpen(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = clampString(normalizeTitleCase(nomeAbreviado), FIELD_LIMITS.nomeCurto);
    if (nomeLimpo.length < 2) {
      setMatError('Informe o nome abreviado do material.');
      return;
    }

    let finalTombo = clampString(tombo, FIELD_LIMITS.tombo);
    if (categoria === 'controlado' && !finalTombo) {
      finalTombo = generateNextTombo(state.materiais);
    }

    const totalNum =
      categoria === 'controlado' ? 1 : Math.max(0, Math.floor(Number(estoqueTotal) || 0));

    let qtdEmUso = editingMat ? editingMat.qtdEmUso : 0;
    let qtdDanificados = editingMat ? editingMat.qtdDanificados : 0;
    if (categoria === 'controlado') {
      qtdEmUso = condicao === 'Em Uso' ? 1 : 0;
      qtdDanificados = condicao === 'Danificado' ? 1 : 0;
    } else if (qtdEmUso + qtdDanificados > totalNum) {
      setMatError(
        `O estoque total (${totalNum}) não pode ser menor que a soma Em Uso + Danificados (${qtdEmUso + qtdDanificados}).`
      );
      return;
    }

    setMatSaving(true);
    setMatError('');
    try {
      await onSave('materiais', editingMat?.id || null, {
        categoria,
        tombo: categoria === 'controlado' ? finalTombo : '',
        nomeAbreviado: nomeLimpo,
        descricao: clampString(descricao, 400),
        estoqueTotal: totalNum,
        qtdEmUso,
        qtdDanificados,
        condicao,
      });
      setMatModalOpen(false);
    } catch (err) {
      setMatError(err instanceof Error ? err.message : 'Erro ao salvar material.');
    } finally {
      setMatSaving(false);
    }
  };

  const openMovimentacao = (m: Material) => {
    setSelectedMat(m);
    setTipoMov(m.categoria === 'controlado' ? 'mudanca_condicao' : 'saida_emprestimo');
    setQtdMov('1');
    setNovaCondicao(m.condicao === 'Disponível' ? 'Em Uso' : 'Disponível');
    setMotivo('');
    setMissaoIdMov('');
    setResponsavelNome(normalizeTitleCase(profile?.displayName || user?.displayName || 'Operador'));
    setDataMov(todayIso());
    setMovError('');
    setMovModalOpen(true);
  };

  const handleConfirmMovimentacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMat) return;
    setMovSaving(true);
    setMovError('');
    try {
      await onMovimentar({
        material: selectedMat,
        tipoMovimentacao: tipoMov,
        quantidade: Math.max(1, Math.floor(Number(qtdMov) || 1)),
        novaCondicao: tipoMov === 'mudanca_condicao' ? novaCondicao : undefined,
        motivo,
        missaoId: missaoIdMov || undefined,
        responsavelNome: normalizeTitleCase(responsavelNome),
        dataMovimentacao: dataMov,
      });
      setMovModalOpen(false);
    } catch (err) {
      setMovError(err instanceof Error ? err.message : 'Falha ao registrar movimentação.');
    } finally {
      setMovSaving(false);
    }
  };



  return (
    <div className="space-y-6">
      <SectionHeader
        title="Almoxarifado e Movimentações"
        subtitle="Controle de materiais controlados (tombamento), materiais de uso e materiais de consumo com movimentações motivadas."
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openNewMaterial}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Material</span>
            </button>
          </div>
        }
      />

      {/* Resumo de Estoque: Total, Em Uso, Danificados, Disponíveis */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Estoque Total</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {totals.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Em Uso</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {totals.emUso}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Danificados</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-1">
            {totals.danificados}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Disponíveis (Total - Uso - Danif.)</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {totals.disponiveis}
          </div>
        </div>
      </div>

      {/* Alternador Estoque x Histórico + Filtros */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('estoque')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'estoque' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Posição de Estoque
            </button>
            <button
              type="button"
              onClick={() => setViewMode('movimentacoes')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'movimentacoes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Histórico de Movimentações ({state.movimentacoes.length})
            </button>
          </div>

          {viewMode === 'estoque' && (
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCatFilter('todas')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  catFilter === 'todas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Todas Categorias
              </button>
              {CATEGORIAS_MATERIAL.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCatFilter(c.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    catFilter === c.value ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar material ou tombo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {viewMode === 'estoque' ? (
        filteredMateriais.length === 0 ? (
          <EmptyState
            title="Nenhum material cadastrado"
            description="Cadastre itens controlados com tombo, materiais de uso ou materiais de consumo."
            actionLabel="Cadastrar Material"
            onAction={openNewMaterial}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Tombo / Categoria"
                      sortKey="tombo"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                    />
                    <SortableTh
                      label="Nome Abreviado / Descrição"
                      sortKey="nome"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                    />
                    <SortableTh
                      label="Total"
                      sortKey="total"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Em Uso"
                      sortKey="emUso"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Danificados"
                      sortKey="danificados"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Disponíveis"
                      sortKey="disponiveis"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Condição"
                      sortKey="condicao"
                      sortConfig={matSort.sortConfig}
                      onSort={matSort.toggleSort}
                    />
                    <th className="px-4 py-3 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {matSort.sortedItems.map((m) => {
                    const disp = getDisponiveis(m);
                    const tone =
                      m.condicao === 'Disponível'
                        ? 'success'
                        : m.condicao === 'Em Uso'
                        ? 'warning'
                        : 'danger';
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-slate-800">
                            {m.tombo || 'Sem tombo'}
                          </div>
                          <div className="text-xs text-slate-500">{categoriaLabel(m.categoria)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{m.nomeAbreviado}</div>
                          {m.descricao && (
                            <div className="text-xs text-slate-500 max-w-md">{m.descricao}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{m.estoqueTotal}</td>
                        <td className="px-4 py-3 text-right font-mono text-amber-700 tabular-nums">
                          {m.qtdEmUso}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-rose-700 tabular-nums">
                          {m.qtdDanificados}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {disp}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText label={m.condicao} tone={tone} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openMovimentacao(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors mr-1"
                            title="Movimentar Estoque"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>Movimentar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditMaterial(m)}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete('materiais', m.id)}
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
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Data"
                    sortKey="data"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                  <SortableTh
                    label="Material"
                    sortKey="material"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                  <SortableTh
                    label="Tipo de Movimentação"
                    sortKey="tipo"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                  <SortableTh
                    label="Qtd"
                    sortKey="quantidade"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                    align="right"
                  />
                  <SortableTh
                    label="Condição"
                    sortKey="condicao"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                  <SortableTh
                    label="Motivação (Obrigatória)"
                    sortKey="motivo"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                  <SortableTh
                    label="Responsável / Missão"
                    sortKey="responsavel"
                    sortConfig={movSort.sortConfig}
                    onSort={movSort.toggleSort}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movSort.sortedItems.map((mov) => (
                    <tr key={mov.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateBR(mov.dataMovimentacao)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>{mov.materialNome}</div>
                        <div className="text-xs text-slate-500">{categoriaLabel(mov.categoria)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {tipoMovLabel(mov.tipoMovimentacao)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {mov.quantidade}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {mov.condicaoAnterior} → {mov.condicaoNova}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 max-w-md">{mov.motivo}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{mov.responsavelNome}</div>
                        {mov.missaoId && (
                          <div className="text-slate-500">
                            Missão: {missaoMap.get(mov.missaoId) || mov.missaoId}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                {movSort.sortedItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                      Nenhuma movimentação registrada até o momento.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Cadastro/Edição Material */}
      <Modal
        open={matModalOpen}
        title={editingMat ? 'Editar Material' : 'Cadastrar Material no Almoxarifado'}
        onClose={() => setMatModalOpen(false)}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          {matError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {matError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Categoria *</label>
              <select
                value={categoria}
                onChange={(e) => {
                  const val = e.target.value as CategoriaMaterial;
                  setCategoria(val);
                  if (val === 'controlado') {
                    setEstoqueTotal('1');
                    if (!tombo) setTombo(generateNextTombo(state.materiais));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {CATEGORIAS_MATERIAL.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Condição *</label>
              <select
                value={condicao}
                onChange={(e) => setCondicao(e.target.value as CondicaoMaterial)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {CONDICOES_MATERIAL.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {categoria === 'controlado' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tombo (código patrimonial) *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={tombo}
                  onChange={(e) => setTombo(e.target.value)}
                  placeholder="ceman0001"
                  className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setTombo(generateNextTombo(state.materiais))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Gerar Código</span>
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estoque Total (Quantidade) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={estoqueTotal}
                onChange={(e) => setEstoqueTotal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nome Abreviado *</label>
            <input
              type="text"
              required
              value={nomeAbreviado}
              onChange={(e) => setNomeAbreviado(e.target.value)}
              placeholder="Ex.: Roçadeira Stihl / Enxada Larga"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descrição</label>
            <textarea
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMatModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={matSaving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {matSaving ? 'Salvando...' : 'Salvar Material'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Movimentação Motivada */}
      <Modal
        open={movModalOpen}
        title={`Movimentação de Estoque — ${selectedMat?.nomeAbreviado || ''}`}
        onClose={() => setMovModalOpen(false)}
        maxWidth="max-w-lg"
      >
        {selectedMat && (
          <form onSubmit={handleConfirmMovimentacao} className="space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex flex-wrap gap-4 font-mono tabular-nums">
              <span>Total: {selectedMat.estoqueTotal}</span>
              <span>Em Uso: {selectedMat.qtdEmUso}</span>
              <span>Danificados: {selectedMat.qtdDanificados}</span>
              <span className="font-bold text-emerald-700">
                Disponível: {getDisponiveis(selectedMat)}
              </span>
            </div>

            {movError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {movError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo de Movimentação *
              </label>
              <select
                value={tipoMov}
                onChange={(e) => setTipoMov(e.target.value as TipoMovimentacaoEstoque)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {TIPOS_MOVIMENTACAO.filter(
                  (t) =>
                    selectedMat.categoria !== 'controlado' ||
                    (t.value !== 'entrada_compra' && t.value !== 'entrada_oficio')
                ).map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantidade *</label>
                <input
                  type="number"
                  min={1}
                  max={selectedMat.categoria === 'controlado' ? 1 : 100000}
                  disabled={selectedMat.categoria === 'controlado'}
                  value={selectedMat.categoria === 'controlado' ? '1' : qtdMov}
                  onChange={(e) => setQtdMov(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                <input
                  type="date"
                  required
                  value={dataMov}
                  onChange={(e) => setDataMov(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {tipoMov === 'mudanca_condicao' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nova Condição *
                </label>
                <select
                  value={novaCondicao}
                  onChange={(e) => setNovaCondicao(e.target.value as CondicaoMaterial)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {CONDICOES_MATERIAL.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={responsavelNome}
                  onChange={(e) => setResponsavelNome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Missão Vinculada (opcional)
                </label>
                <select
                  value={missaoIdMov}
                  onChange={(e) => setMissaoIdMov(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Sem vínculo de missão</option>
                  {state.missoes.map((mis) => (
                    <option key={mis.id} value={mis.id}>
                      {mis.titulo}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motivação da Movimentação (Campo Obrigatório) *
              </label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Descreva o ofício, nota fiscal, frente de serviço ou motivo da avaria/baixa..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMovModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={movSaving}
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
              >
                {movSaving ? 'Registrando...' : 'Confirmar Movimentação'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
