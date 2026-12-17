import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  FileText,
  Link2,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import {
  buildFieldReportLink,
  clampString,
  formatDateBR,
  getTeamColorToken,
  normalizeTitleCase,
  todayIso,
} from '../lib/utils';
import {
  ConferenciaMaterialItem,
  FIELD_LIMITS,
  FrequenciaEgressoItem,
  Material,
  MaterialPrevistoMissao,
  Missao,
  RelatorioComponente,
  RelatorioFoto,
  STATUS_MISSAO,
  StatusMissao,
  TipoMovimentacaoEstoque,
  TipoPessoaOperacional,
} from '../types/ceman';
import { PedidoMaterialModal } from './PedidoMaterialModal';
import { RelatorioMissaoView } from './RelatorioMissaoView';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface MissoesViewProps {
  state: CemanState;
  initialTab?: 'lista' | 'relatorios';
  onConsumedInitialTab?: () => void;
  preselectedMissaoId?: string;
  onClearPreselectedMissao?: () => void;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
  onMovimentar: (params: {
    material: Material;
    tipoMovimentacao: TipoMovimentacaoEstoque;
    quantidade: number;
    motivo: string;
    missaoId?: string;
    responsavelNome: string;
    dataMovimentacao: string;
  }) => Promise<void>;
  onSaveRelatorio: (params: {
    missao: Missao;
    localDemanda: string;
    dataExecucao: string;
    horaInicio: string;
    encarregadoTipo: TipoPessoaOperacional;
    encarregadoId: string;
    encarregadoNome: string;
    descricaoServico: string;
    componentes: Omit<RelatorioComponente, 'id' | 'createdBy'>[];
    egressos: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[];
    materiais: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[];
    fotos?: Omit<RelatorioFoto, 'id' | 'createdBy'>[];
  }) => Promise<string | undefined>;
  onLoadSubcolecoesRelatorio: (relatorioId: string) => Promise<{
    componentes: RelatorioComponente[];
    egressos: FrequenciaEgressoItem[];
    materiais: ConferenciaMaterialItem[];
    fotos: RelatorioFoto[];
  }>;
  onAbrirRelatorioCampo: (missaoId: string) => void;
}

export function MissoesView({
  state,
  initialTab,
  onConsumedInitialTab,
  preselectedMissaoId,
  onClearPreselectedMissao,
  onSave,
  onDelete,
  onMovimentar,
  onSaveRelatorio,
  onLoadSubcolecoesRelatorio,
  onAbrirRelatorioCampo,
}: MissoesViewProps) {
  const [activeTab, setActiveTab] = useState<'lista' | 'relatorios'>(initialTab || 'lista');
  const [internalRelMissaoId, setInternalRelMissaoId] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todas');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Missao | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      onConsumedInitialTab?.();
    }
  }, [initialTab, onConsumedInitialTab]);

  useEffect(() => {
    if (preselectedMissaoId) {
      setActiveTab('relatorios');
    }
  }, [preselectedMissaoId]);

  // Pedido de Material direto da Missão
  const [pedidoMissao, setPedidoMissao] = useState<Missao | null>(null);

  const [titulo, setTitulo] = useState('');
  const [local, setLocal] = useState('');
  const [dataInicioPrevisto, setDataInicioPrevisto] = useState(todayIso());
  const [prazoPrevisto, setPrazoPrevisto] = useState(todayIso());
  const [equipeTrabalhoId, setEquipeTrabalhoId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [status, setStatus] = useState<StatusMissao>('Solicitada');
  const [solicitante, setSolicitante] = useState('');
  const [dataPedido, setDataPedido] = useState(todayIso());
  const [responsavelPedido, setResponsavelPedido] = useState('');
  const [contatoResponsavel, setContatoResponsavel] = useState('');
  const [suite, setSuite] = useState('');
  const [inicioExecucao, setInicioExecucao] = useState('');
  const [fimExecucao, setFimExecucao] = useState('');
  const [obs, setObs] = useState('');
  const [encarregadoTipo, setEncarregadoTipo] = useState<TipoPessoaOperacional>('servidor');
  const [encarregadoId, setEncarregadoId] = useState('');
  const [materiaisPrevistos, setMateriaisPrevistos] = useState<MaterialPrevistoMissao[]>([]);
  const [matPrevSelectId, setMatPrevSelectId] = useState('');
  const [matPrevQtd, setMatPrevQtd] = useState('1');

  const equipeInfoMap = useMemo(() => {
    const map = new Map<string, { nome: string; cor?: string; idx: number }>();
    state.equipesTrabalho.forEach((et, idx) => {
      map.set(et.id, { nome: et.nome, cor: et.cor, idx });
    });
    return map;
  }, [state.equipesTrabalho]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.missoes.filter((m) => {
      const stOk = statusFilter === 'todas' || m.status === statusFilter;
      const eqNome = m.equipeTrabalhoId ? equipeInfoMap.get(m.equipeTrabalhoId)?.nome || '' : '';
      const qOk =
        !q ||
        m.titulo.toLowerCase().includes(q) ||
        (m.local || '').toLowerCase().includes(q) ||
        m.solicitante.toLowerCase().includes(q) ||
        eqNome.toLowerCase().includes(q) ||
        (m.suite || '').toLowerCase().includes(q);
      return stOk && qOk;
    });
  }, [state.missoes, search, statusFilter, equipeInfoMap]);

  const {
    sortedItems: sortedMissoes,
    sortConfig,
    requestSort,
  } = useTableSort(
    filtered,
    {
      titulo: (m) => m.titulo,
      equipe: (m) => (m.equipeTrabalhoId ? equipeInfoMap.get(m.equipeTrabalhoId)?.nome || '' : ''),
      inicio: (m) => m.dataInicioPrevisto || m.dataPedido || '',
      solicitante: (m) => m.solicitante,
      status: (m) => m.status,
    },
    { key: 'inicio', direction: 'desc' }
  );

  const normalizeDateField = (raw?: string): string => {
    if (!raw) return '';
    const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  };

  const openNew = () => {
    setEditing(null);
    setTitulo('');
    setLocal('');
    setDataInicioPrevisto(todayIso());
    setPrazoPrevisto(todayIso());
    setEquipeTrabalhoId(state.equipesTrabalho[0]?.id || '');
    setEncarregadoTipo('servidor');
    setEncarregadoId(state.servidores[0]?.id || '');
    setMateriaisPrevistos([]);
    setMatPrevSelectId('');
    setMatPrevQtd('1');
    setDescricao('');
    setStatus('Solicitada');
    setSolicitante('');
    setDataPedido(todayIso());
    setResponsavelPedido('');
    setContatoResponsavel('');
    setSuite('');
    setInicioExecucao('');
    setFimExecucao('');
    setObs('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (m: Missao) => {
    setEditing(m);
    setTitulo(m.titulo);
    setLocal(m.local || '');
    setDataInicioPrevisto(m.dataInicioPrevisto || m.dataPedido || todayIso());
    setPrazoPrevisto(m.prazoPrevisto || m.dataInicioPrevisto || m.dataPedido || todayIso());
    setEquipeTrabalhoId(m.equipeTrabalhoId || '');
    setEncarregadoTipo(m.encarregadoTipo || 'servidor');
    setEncarregadoId(m.encarregadoId || '');
    setMateriaisPrevistos(m.materiaisPrevistos ? [...m.materiaisPrevistos] : []);
    setMatPrevSelectId('');
    setMatPrevQtd('1');
    setDescricao(m.descricao || '');
    setStatus(m.status);
    setSolicitante(m.solicitante);
    setDataPedido(m.dataPedido);
    setResponsavelPedido(m.responsavelPedido);
    setContatoResponsavel(m.contatoResponsavel || '');
    setSuite(m.suite || '');
    setInicioExecucao(normalizeDateField(m.inicioExecucao));
    setFimExecucao(normalizeDateField(m.fimExecucao));
    setObs(m.obs || '');
    setFormError('');
    setModalOpen(true);
  };

  const addMaterialPrevisto = () => {
    if (!matPrevSelectId) return;
    const mat = state.materiais.find((x) => x.id === matPrevSelectId);
    if (!mat) return;
    const qtd = Math.max(1, Math.min(100000, Math.floor(Number(matPrevQtd) || 1)));
    setMateriaisPrevistos((prev) => {
      const idx = prev.findIndex((item) => item.materialId === mat.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantidadePrevista: item.quantidadePrevista + qtd } : item
        );
      }
      return [
        ...prev,
        {
          materialId: mat.id,
          tombo: mat.tombo || '',
          nomeAbreviado: mat.nomeAbreviado,
          quantidadePrevista: qtd,
        },
      ];
    });
    setMatPrevSelectId('');
    setMatPrevQtd('1');
  };

  const handleCopyMobileLink = async (missaoId: string) => {
    const link = buildFieldReportLink(missaoId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(missaoId);
      setTimeout(() => setCopiedId((prev) => (prev === missaoId ? null : prev)), 2500);
    } catch {
      setCopiedId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tituloNorm = clampString(normalizeTitleCase(titulo), 160);
    if (tituloNorm.length < 2) {
      setFormError('Informe o nome/título da missão.');
      return;
    }
    const localNorm = clampString(normalizeTitleCase(local), 200);
    if (localNorm.length < 2) {
      setFormError('Informe o local da missão.');
      return;
    }
    if (dataInicioPrevisto && prazoPrevisto && prazoPrevisto < dataInicioPrevisto) {
      setFormError('O prazo previsto não pode ser anterior à data de início prevista.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      let encNome = '';
      if (encarregadoId) {
        if (encarregadoTipo === 'servidor') {
          encNome = state.servidores.find((s) => s.id === encarregadoId)?.nome || '';
        } else {
          encNome = state.terceirizados.find((t) => t.id === encarregadoId)?.nome || '';
        }
      }

      const payload: Record<string, unknown> = {
        titulo: tituloNorm,
        local: localNorm,
        dataInicioPrevisto: clampString(dataInicioPrevisto, 20),
        prazoPrevisto: clampString(prazoPrevisto || dataInicioPrevisto, 20),
        equipeTrabalhoId: equipeTrabalhoId || '',
        encarregadoTipo,
        encarregadoId: encarregadoId || '',
        encarregadoNome: clampString(encNome, FIELD_LIMITS.nome),
        materiaisPrevistos: materiaisPrevistos.slice(0, 50),
        descricao: clampString(descricao, FIELD_LIMITS.descricaoMissao),
        status,
        solicitante: clampString(normalizeTitleCase(solicitante), FIELD_LIMITS.nome),
        dataPedido,
        responsavelPedido: clampString(normalizeTitleCase(responsavelPedido), FIELD_LIMITS.nome),
        contatoResponsavel: clampString(contatoResponsavel, 60),
        suite: clampString(suite, 60),
        inicioExecucao: clampString(inicioExecucao, 30),
        fimExecucao: clampString(fimExecucao, 30),
        obs: clampString(obs, FIELD_LIMITS.obsMissao),
      };

      await onSave('missoes', editing?.id || null, payload);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar missão.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <SectionHeader
          title="Controle de Missões"
          subtitle="Cadastro de missões, previsão de execução, link de relatório móvel e relatórios de execução."
          action={
            activeTab === 'lista' ? (
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Missão</span>
              </button>
            ) : undefined
          }
        />
      </div>

      {/* Subnavegação interna: Missões Cadastradas | Relatórios de Missão */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit no-print">
        <button
          type="button"
          onClick={() => setActiveTab('lista')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'lista'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Missões Cadastradas ({state.missoes.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('relatorios')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'relatorios'
              ? 'bg-white text-emerald-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Relatórios de Missão ({state.relatoriosMissao.length})</span>
        </button>
      </div>

      {activeTab === 'relatorios' ? (
        <RelatorioMissaoView
          embedded
          state={state}
          preselectedMissaoId={internalRelMissaoId || preselectedMissaoId}
          onClearPreselectedMissao={() => {
            setInternalRelMissaoId(undefined);
            onClearPreselectedMissao?.();
          }}
          onSaveRelatorio={onSaveRelatorio}
          onLoadSubcolecoes={onLoadSubcolecoesRelatorio}
          onMovimentarEstoque={onMovimentar}
          onDelete={onDelete}
          onAbrirRelatorioCampo={(id) => {
            if (id) onAbrirRelatorioCampo(id);
            else if (state.missoes[0]) onAbrirRelatorioCampo(state.missoes[0].id);
          }}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar missão, local, equipe ou Suite..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setStatusFilter('todas')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              statusFilter === 'todas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Todas
          </button>
          {STATUS_MISSAO.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma missão cadastrada"
          description="Registre uma nova demanda de manutenção, capina ou limpeza para plotá-la no calendário de processos."
          actionLabel="Registrar Missão"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Missão / Local"
                    sortKey="titulo"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Equipe Designada"
                    sortKey="equipe"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Início / Prazo Previsto"
                    sortKey="inicio"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Solicitante / Suite"
                    sortKey="solicitante"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label="Status"
                    sortKey="status"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedMissoes.map((m) => {
                  const tone =
                    m.status === 'Finalizada'
                      ? 'success'
                      : m.status === 'Em Andamento'
                      ? 'warning'
                      : 'neutral';
                  const eqInfo = m.equipeTrabalhoId ? equipeInfoMap.get(m.equipeTrabalhoId) : undefined;
                  const eqColor = eqInfo ? getTeamColorToken(eqInfo.cor, eqInfo.idx) : null;
                  const isCopied = copiedId === m.id;

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{m.titulo}</div>
                        <div className="text-xs font-medium text-emerald-800 mt-0.5">
                          Local: {m.local || 'Não informado'}
                        </div>
                        {m.descricao && (
                          <div className="text-xs text-slate-500 max-w-md line-clamp-2 mt-0.5">
                            {m.descricao}
                          </div>
                        )}
                        {m.materiaisPrevistos && m.materiaisPrevistos.length > 0 && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Materiais previstos: {m.materiaisPrevistos.length} item(ns)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {eqInfo && eqColor ? (
                          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-800">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${eqColor.dot}`} />
                            <span>{eqInfo.nome}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Sem equipe</span>
                        )}
                        {m.encarregadoNome && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Enc.: {m.encarregadoNome}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        <div>Início: {formatDateBR(m.dataInicioPrevisto || m.dataPedido)}</div>
                        <div>Prazo: {formatDateBR(m.prazoPrevisto || m.dataInicioPrevisto)}</div>
                        {m.inicioExecucao && (
                          <div className="text-slate-400">
                            Exec.: {formatDateBR(m.inicioExecucao.slice(0, 10))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{m.solicitante}</div>
                        <div className="text-xs text-slate-500">
                          Resp.: {m.responsavelPedido}
                        </div>
                        {m.suite && (
                          <div className="text-xs font-mono text-slate-500 mt-0.5">
                            {m.suite}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText label={m.status} tone={tone} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyMobileLink(m.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md mr-1 transition-colors ${
                            isCopied
                              ? 'bg-emerald-700 text-white'
                              : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                          }`}
                          title="Copiar link do relatório para acesso em celular"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Link Mobile</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onAbrirRelatorioCampo(m.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md mr-1"
                          title="Abrir formulário de campo (visão mobile)"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Campo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPedidoMissao(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md mr-1"
                          title="Pedir Material do Estoque"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          <span>Material</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInternalRelMissaoId(m.id);
                            setActiveTab('relatorios');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md mr-1"
                          title="Preencher Relatório de Missão"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Relatório</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete('missoes', m.id)}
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
        </>
      )}

      {/* Modal Cadastro/Edição Missão */}
      <Modal
        open={modalOpen}
        title={editing ? 'Editar Missão' : 'Nova Missão'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Missão (Título) *
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                onBlur={() => setTitulo((v) => normalizeTitleCase(v))}
                placeholder="Ex.: Capina e Limpeza Externa"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusMissao)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {STATUS_MISSAO.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Local *</label>
              <input
                type="text"
                required
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                onBlur={() => setLocal((v) => normalizeTitleCase(v))}
                placeholder="Ex.: Sede MP CE"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Equipe de Trabalho Designada
              </label>
              <select
                value={equipeTrabalhoId}
                onChange={(e) => setEquipeTrabalhoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Sem equipe designada</option>
                {state.equipesTrabalho.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data Início Previsto *
              </label>
              <input
                type="date"
                required
                value={dataInicioPrevisto}
                onChange={(e) => {
                  const val = e.target.value;
                  setDataInicioPrevisto(val);
                  if (!prazoPrevisto || prazoPrevisto < val) {
                    setPrazoPrevisto(val);
                  }
                }}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Prazo Previsto *
              </label>
              <input
                type="date"
                required
                value={prazoPrevisto}
                min={dataInicioPrevisto || undefined}
                onChange={(e) => setPrazoPrevisto(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descrição</label>
            <textarea
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Solicitante *</label>
              <input
                type="text"
                required
                value={solicitante}
                onChange={(e) => setSolicitante(e.target.value)}
                onBlur={() => setSolicitante((v) => normalizeTitleCase(v))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data do Pedido *
              </label>
              <input
                type="date"
                required
                value={dataPedido}
                onChange={(e) => setDataPedido(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável pelo Pedido *
              </label>
              <input
                type="text"
                required
                value={responsavelPedido}
                onChange={(e) => setResponsavelPedido(e.target.value)}
                onBlur={() => setResponsavelPedido((v) => normalizeTitleCase(v))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contato Responsável
              </label>
              <input
                type="text"
                value={contatoResponsavel}
                onChange={(e) => setContatoResponsavel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Suite (Nº Processo)
              </label>
              <input
                type="text"
                value={suite}
                onChange={(e) => setSuite(e.target.value)}
                placeholder="SUITE-2026..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Início Execução (Real)
              </label>
              <input
                type="date"
                value={inicioExecucao}
                onChange={(e) => setInicioExecucao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fim Execução (Real)
              </label>
              <input
                type="date"
                value={fimExecucao}
                min={inicioExecucao || undefined}
                onChange={(e) => setFimExecucao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Encarregado da Missão (usado para validação exclusiva no link de campo) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Categoria do Encarregado (para Link de Campo)
              </label>
              <select
                value={encarregadoTipo}
                onChange={(e) => {
                  setEncarregadoTipo(e.target.value as TipoPessoaOperacional);
                  setEncarregadoId('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="servidor">Servidor (valida Matrícula)</option>
                <option value="terceirizado">Terceirizado (valida CPF)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Encarregado Designado
              </label>
              <select
                value={encarregadoId}
                onChange={(e) => setEncarregadoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">Livre (qualquer encarregado ativo)</option>
                {encarregadoTipo === 'servidor'
                  ? state.servidores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.qra} — {s.nome} (Mat. {s.matricula})
                      </option>
                    ))
                  : state.terceirizados.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome} ({t.funcao})
                      </option>
                    ))}
              </select>
            </div>
          </div>

          {/* Lista de Materiais Previstos (Almoxarifado -> carrega automaticamente na conferência) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Lista de Materiais Previstos (Almoxarifado)
              </div>
              <p className="text-xs text-slate-500">
                Os itens e quantidades abaixo serão carregados automaticamente na conferência de material do relatório da missão.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={matPrevSelectId}
                onChange={(e) => setMatPrevSelectId(e.target.value)}
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Selecionar material do almoxarifado...</option>
                {state.materiais.map((mat) => (
                  <option key={mat.id} value={mat.id}>
                    {mat.tombo ? `[${mat.tombo}] ` : ''}
                    {mat.nomeAbreviado}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={100000}
                value={matPrevQtd}
                onChange={(e) => setMatPrevQtd(e.target.value)}
                placeholder="Qtd"
                className="w-24 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                onClick={addMaterialPrevisto}
                className="px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                + Adicionar
              </button>
            </div>

            {materiaisPrevistos.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                {materiaisPrevistos.map((mp, idx) => (
                  <div
                    key={mp.materialId}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900">{mp.nomeAbreviado}</span>
                      {mp.tombo && (
                        <span className="ml-1.5 font-mono text-slate-500">({mp.tombo})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500">Qtd prevista:</span>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={mp.quantidadePrevista}
                        onChange={(e) =>
                          setMateriaisPrevistos((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, quantidadePrevista: Math.max(1, Number(e.target.value) || 1) }
                                : row
                            )
                          )
                        }
                        className="w-16 px-2 py-1 text-xs font-mono border border-slate-300 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMateriaisPrevistos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1 text-slate-400 hover:text-rose-700"
                        title="Remover"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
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
              {saving ? 'Salvando...' : 'Salvar Missão'}
            </button>
          </div>
        </form>
      </Modal>

      <PedidoMaterialModal
        open={Boolean(pedidoMissao)}
        onClose={() => setPedidoMissao(null)}
        state={state}
        missaoId={pedidoMissao?.id}
        missaoTitulo={pedidoMissao?.titulo}
        onConfirmPedido={onMovimentar}
      />
    </div>
  );
}
