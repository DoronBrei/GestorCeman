import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Eye,
  FileText,
  ImagePlus,
  Link2,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import {
  buildFieldReportLink,
  clampString,
  compressReportPhotoToDataUrl,
  formatDateBR,
  generateId,
  normalizeCpfDigits,
  normalizeTitleCase,
  nowTimeHHMM,
  todayIso,
} from '../lib/utils';
import {
  CONDICOES_MATERIAL,
  ConferenciaMaterialItem,
  CondicaoMaterial,
  Egresso,
  FIELD_LIMITS,
  FrequenciaEgressoItem,
  Material,
  Missao,
  MomentoFotoMissao,
  RelatorioComponente,
  RelatorioFoto,
  RelatorioMissao,
  TipoMovimentacaoEstoque,
  TipoPessoaOperacional,
} from '../types/ceman';
import { useTableSort } from '../lib/tableSort';
import { PedidoMaterialModal } from './PedidoMaterialModal';
import { EmptyState, Modal, SectionHeader, SortableTh, StarRating } from './ui/Primitives';

function buildMateriaisFromMission(
  mission: Missao | null
): Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[] {
  if (!mission?.materiaisPrevistos || mission.materiaisPrevistos.length === 0) {
    return [];
  }
  return mission.materiaisPrevistos.map((mp) => ({
    materialId: mp.materialId,
    tombo: mp.tombo || '',
    nomeAbreviado: mp.nomeAbreviado,
    quantidadePrevista: mp.quantidadePrevista,
    quantidade: mp.quantidadePrevista,
    condicao: 'Em Uso',
    conferido: false,
    justificativaDivergencia: '',
    obs: '',
  }));
}

function buildEgressosForTeam(
  equipeId: string,
  egressos: Egresso[]
): Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[] {
  const list = equipeId
    ? egressos.filter((eg) => eg.equipeTrabalhoId === equipeId)
    : egressos;
  return list.map((eg) => ({
    egressoId: eg.id,
    egressoNome: eg.nome,
    presente: true,
    avaliacao: 5,
    obs: '',
  }));
}

type FormFotoItem = Omit<RelatorioFoto, 'createdBy'>;

const MOMENTOS_FOTO: MomentoFotoMissao[] = ['Antes', 'Durante', 'Depois', 'Geral'];

interface RelatorioMissaoViewProps {
  state: CemanState;
  preselectedMissaoId?: string;
  onClearPreselectedMissao?: () => void;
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
  onLoadSubcolecoes: (relatorioId: string) => Promise<{
    componentes: RelatorioComponente[];
    egressos: FrequenciaEgressoItem[];
    materiais: ConferenciaMaterialItem[];
    fotos: RelatorioFoto[];
  }>;
  onMovimentarEstoque: (params: {
    material: Material;
    tipoMovimentacao: TipoMovimentacaoEstoque;
    quantidade: number;
    motivo: string;
    missaoId?: string;
    responsavelNome: string;
    dataMovimentacao: string;
  }) => Promise<void>;
  onDelete: (col: string, id: string) => Promise<void>;
  onAbrirRelatorioCampo?: (missaoId?: string) => void;
  embedded?: boolean;
}

export function RelatorioMissaoView({
  state,
  preselectedMissaoId,
  onClearPreselectedMissao,
  onSaveRelatorio,
  onLoadSubcolecoes,
  onMovimentarEstoque,
  onDelete,
  onAbrirRelatorioCampo,
  embedded = false,
}: RelatorioMissaoViewProps) {
  const [modoForm, setModoForm] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Campos do formulário
  const [missaoId, setMissaoId] = useState('');
  const [localDemanda, setLocalDemanda] = useState('');
  const [dataExecucao, setDataExecucao] = useState(todayIso());
  const [horaInicio, setHoraInicio] = useState(nowTimeHHMM());
  const [encarregadoTipo, setEncarregadoTipo] = useState<TipoPessoaOperacional>('servidor');
  const [encarregadoId, setEncarregadoId] = useState('');
  const [descricaoServico, setDescricaoServico] = useState('');

  // Componentes (policial/servidor ou terceirizado)
  const [componentes, setComponentes] = useState<
    Omit<RelatorioComponente, 'id' | 'createdBy'>[]
  >([]);
  const [compTipo, setCompTipo] = useState<TipoPessoaOperacional>('servidor');
  const [compPessoaId, setCompPessoaId] = useState('');

  // Egressos designados (por equipe + inclusão extraordinária manual por nome/CPF)
  const [equipeEgressosId, setEquipeEgressosId] = useState('');
  const [egressoSearch, setEgressoSearch] = useState('');
  const [egressosList, setEgressosList] = useState<
    Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[]
  >([]);
  const [egressoToAdd, setEgressoToAdd] = useState('');

  // Conferência de Material
  const [materiaisList, setMateriaisList] = useState<
    Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[]
  >([]);
  const [matToAdd, setMatToAdd] = useState('');
  const [pedidoModalOpen, setPedidoModalOpen] = useState(false);

  // Registro Fotográfico (comprimido para relatório)
  const [fotosList, setFotosList] = useState<FormFotoItem[]>([]);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Visualização / Impressão
  const [viewRelatorio, setViewRelatorio] = useState<RelatorioMissao | null>(null);
  const [viewSub, setViewSub] = useState<{
    componentes: RelatorioComponente[];
    egressos: FrequenciaEgressoItem[];
    materiais: ConferenciaMaterialItem[];
    fotos: RelatorioFoto[];
  } | null>(null);
  const [viewLoading, setViewLoading] = useState(false);

  const selectedMissao = useMemo(
    () => state.missoes.find((m) => m.id === missaoId) || null,
    [state.missoes, missaoId]
  );

  const egressosExtraFiltrados = useMemo(() => {
    const q = egressoSearch.trim().toLowerCase();
    const qDigits = normalizeCpfDigits(egressoSearch);
    const existingIds = new Set(egressosList.map((item) => item.egressoId));
    return state.egressos.filter((eg) => {
      if (existingIds.has(eg.id)) return false;
      if (!q && !qDigits) return true;
      const matchName = q ? eg.nome.toLowerCase().includes(q) : false;
      const matchCpf = qDigits
        ? normalizeCpfDigits(eg.cpf || '').includes(qDigits)
        : false;
      return matchName || matchCpf;
    });
  }, [state.egressos, egressosList, egressoSearch]);

  const egressosAccessors = useMemo(
    () => ({
      egressoNome: (eg: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>) => eg.egressoNome,
      presente: (eg: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>) => (eg.presente ? 1 : 0),
      avaliacao: (eg: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>) => eg.avaliacao,
      obs: (eg: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>) => eg.obs || '',
    }),
    []
  );
  const egressosSort = useTableSort(egressosList, egressosAccessors);

  const materiaisAccessors = useMemo(
    () => ({
      nomeAbreviado: (m: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>) =>
        `${m.nomeAbreviado} ${m.tombo || ''}`,
      quantidade: (m: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>) => m.quantidade,
      condicao: (m: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>) => m.condicao,
      conferido: (m: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>) => (m.conferido ? 1 : 0),
      obs: (m: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>) => m.obs || '',
    }),
    []
  );
  const materiaisSort = useTableSort(materiaisList, materiaisAccessors);

  const relatoriosAccessors = useMemo(
    () => ({
      data: (rel: RelatorioMissao) => `${rel.data} ${rel.horaInicio}`,
      missao: (rel: RelatorioMissao) => `${rel.missaoTitulo} ${rel.localDemanda || ''}`,
      encarregado: (rel: RelatorioMissao) => rel.encarregadoNome,
      resumo: (rel: RelatorioMissao) =>
        rel.qtdComponentes + rel.qtdEgressos + rel.qtdMateriais + (rel.qtdFotos ?? 0),
    }),
    []
  );
  const relatoriosSort = useTableSort(state.relatoriosMissao, relatoriosAccessors);

  const viewEgressosItems = useMemo(() => viewSub?.egressos ?? [], [viewSub]);
  const viewEgressosAccessors = useMemo(
    () => ({
      egressoNome: (e: FrequenciaEgressoItem) => e.egressoNome,
      presente: (e: FrequenciaEgressoItem) => (e.presente ? 1 : 0),
      avaliacao: (e: FrequenciaEgressoItem) => e.avaliacao,
      obs: (e: FrequenciaEgressoItem) => e.obs || '',
    }),
    []
  );
  const viewEgressosSort = useTableSort(viewEgressosItems, viewEgressosAccessors);

  const viewMateriaisItems = useMemo(() => viewSub?.materiais ?? [], [viewSub]);
  const viewMateriaisAccessors = useMemo(
    () => ({
      nomeAbreviado: (m: ConferenciaMaterialItem) => `${m.nomeAbreviado} ${m.tombo || ''}`,
      quantidade: (m: ConferenciaMaterialItem) => m.quantidade,
      condicao: (m: ConferenciaMaterialItem) => m.condicao,
      conferido: (m: ConferenciaMaterialItem) => (m.conferido ? 1 : 0),
      obs: (m: ConferenciaMaterialItem) =>
        `${m.justificativaDivergencia || ''} ${m.obs || ''}`,
    }),
    []
  );
  const viewMateriaisSort = useTableSort(viewMateriaisItems, viewMateriaisAccessors);

  const iniciarNovoFormulario = (forcedMissaoId?: string) => {
    const targetMissao =
      state.missoes.find((m) => m.id === forcedMissaoId) || state.missoes[0] || null;
    setMissaoId(targetMissao?.id || '');
    setLocalDemanda(
      targetMissao
        ? targetMissao.local ||
            `${targetMissao.solicitante}${targetMissao.suite ? ` (${targetMissao.suite})` : ''}`
        : ''
    );
    setDataExecucao(todayIso());
    setHoraInicio(nowTimeHHMM());
    if (targetMissao?.encarregadoId) {
      setEncarregadoTipo(targetMissao.encarregadoTipo || 'servidor');
      setEncarregadoId(targetMissao.encarregadoId);
    } else if (state.servidores.length > 0) {
      setEncarregadoTipo('servidor');
      setEncarregadoId(state.servidores[0].id);
    } else if (state.terceirizados.length > 0) {
      setEncarregadoTipo('terceirizado');
      setEncarregadoId(state.terceirizados[0].id);
    } else {
      setEncarregadoId('');
    }
    setDescricaoServico('');
    setComponentes([]);
    const defaultEquipe = targetMissao?.equipeTrabalhoId || '';
    setEquipeEgressosId(defaultEquipe);
    setEgressoSearch('');
    setEgresoToAddReset();
    setEgressosList(buildEgressosForTeam(defaultEquipe, state.egressos));
    setMateriaisList(buildMateriaisFromMission(targetMissao));
    setFotosList([]);
    setPhotoError('');
    setFormError('');
    setModoForm(true);
  };

  function setEgresoToAddReset() {
    setEgressoToAdd('');
  }

  useEffect(() => {
    if (preselectedMissaoId) {
      iniciarNovoFormulario(preselectedMissaoId);
      onClearPreselectedMissao && onClearPreselectedMissao();
    }
  }, [preselectedMissaoId]);

  const handleMissaoChange = (newId: string) => {
    setMissaoId(newId);
    const m = state.missoes.find((item) => item.id === newId) || null;
    if (m) {
      setLocalDemanda(m.local || `${m.solicitante}${m.suite ? ` (${m.suite})` : ''}`);
      if (m.encarregadoId) {
        setEncarregadoTipo(m.encarregadoTipo || 'servidor');
        setEncarregadoId(m.encarregadoId);
      }
      const nextEquipe = m.equipeTrabalhoId || '';
      setEquipeEgressosId(nextEquipe);
      setEgressosList(buildEgressosForTeam(nextEquipe, state.egressos));
      setMateriaisList(buildMateriaisFromMission(m));
    } else {
      setMateriaisList([]);
    }
    setFotosList([]);
    setPhotoError('');
  };

  const handleEquipeEgressosChange = (newEquipeId: string) => {
    setEquipeEgressosId(newEquipeId);
    setEgressosList(buildEgressosForTeam(newEquipeId, state.egressos));
  };

  const handleCopyMobileLink = async (forcedId?: string) => {
    const url = buildFieldReportLink(forcedId || undefined);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignora se área de transferência não estiver disponível
    }
  };

  const getEncarregadoNome = (): string => {
    if (encarregadoTipo === 'servidor') {
      const s = state.servidores.find((x) => x.id === encarregadoId);
      return s ? `${s.nome} (QRA ${s.qra})` : '';
    }
    const t = state.terceirizados.find((x) => x.id === encarregadoId);
    return t ? `${t.nome} (${t.funcao})` : '';
  };

  const addComponente = () => {
    if (!compPessoaId) return;
    if (componentes.some((c) => c.pessoaId === compPessoaId && c.tipo === compTipo)) return;
    if (compTipo === 'servidor') {
      const s = state.servidores.find((x) => x.id === compPessoaId);
      if (!s) return;
      setComponentes((prev) => [
        ...prev,
        { tipo: 'servidor', pessoaId: s.id, nome: s.nome, identificacao: `QRA ${s.qra}` },
      ]);
    } else {
      const t = state.terceirizados.find((x) => x.id === compPessoaId);
      if (!t) return;
      setComponentes((prev) => [
        ...prev,
        { tipo: 'terceirizado', pessoaId: t.id, nome: t.nome, identificacao: t.funcao },
      ]);
    }
    setCompPessoaId('');
  };

  const addEgresso = () => {
    if (!egressoToAdd) return;
    if (egressosList.some((e) => e.egressoId === egressoToAdd)) return;
    const eg = state.egressos.find((x) => x.id === egressoToAdd);
    if (!eg) return;
    setEgressosList((prev) => [
      ...prev,
      { egressoId: eg.id, egressoNome: eg.nome, presente: true, avaliacao: 5, obs: '' },
    ]);
    setEgressoToAdd('');
  };

  const addMaterial = () => {
    if (!matToAdd) return;
    const mat = state.materiais.find((m) => m.id === matToAdd);
    if (!mat) return;
    setMateriaisList((prev) => [
      ...prev,
      {
        materialId: mat.id,
        tombo: mat.tombo || '',
        nomeAbreviado: mat.nomeAbreviado,
        quantidade: 1,
        condicao: mat.condicao,
        conferido: true,
        justificativaDivergencia: '',
        obs: '',
      },
    ]);
    setMatToAdd('');
  };

  const handleAddFotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = FIELD_LIMITS.maxFotosRelatorio - fotosList.length;
    if (remainingSlots <= 0) {
      setPhotoError(`Limite máximo de ${FIELD_LIMITS.maxFotosRelatorio} fotos por relatório atingido.`);
      return;
    }

    setCompressingPhoto(true);
    setPhotoError('');
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      const added: FormFotoItem[] = [];
      for (const file of selected) {
        const compressed = await compressReportPhotoToDataUrl(file);
        added.push({
          id: generateId('foto'),
          imagemData: compressed,
          momento: 'Geral',
          legenda: '',
          registradoEm: nowTimeHHMM(),
        });
      }
      setFotosList((prev) => [...prev, ...added].slice(0, FIELD_LIMITS.maxFotosRelatorio));
      if (files.length > remainingSlots) {
        setPhotoError(
          `Apenas ${remainingSlots} foto(s) adicionada(s) para respeitar o máximo de ${FIELD_LIMITS.maxFotosRelatorio} por relatório.`
        );
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erro ao processar imagem selecionada.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMissao) {
      setFormError('Selecione a missão executada.');
      return;
    }
    const encNome = getEncarregadoNome();
    if (!encarregadoId || !encNome) {
      setFormError('Selecione o encarregado responsável (policial/servidor ou terceirizado).');
      return;
    }
    if (clampString(descricaoServico, FIELD_LIMITS.descricaoServico).length < 3) {
      setFormError('Descreva o serviço efetuado (mínimo 3 caracteres).');
      return;
    }

    for (const mat of materiaisList) {
      if (
        typeof mat.quantidadePrevista === 'number' &&
        mat.quantidade !== mat.quantidadePrevista &&
        clampString(mat.justificativaDivergencia, 500).length < 3
      ) {
        setFormError(
          `Informe a justificativa de divergência para "${mat.nomeAbreviado}" (previsto ${mat.quantidadePrevista}, conferido ${mat.quantidade}).`
        );
        return;
      }
    }

    setSaving(true);
    setFormError('');
    try {
      await onSaveRelatorio({
        missao: selectedMissao,
        localDemanda: clampString(localDemanda, 200),
        dataExecucao,
        horaInicio,
        encarregadoTipo,
        encarregadoId,
        encarregadoNome: encNome,
        descricaoServico,
        componentes,
        egressos: egressosList,
        materiais: materiaisList,
        fotos: fotosList.map(({ id: _id, ...rest }) => rest),
      });
      setModoForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar relatório.');
    } finally {
      setSaving(false);
    }
  };

  const abrirVisualizacao = async (rel: RelatorioMissao) => {
    setViewRelatorio(rel);
    setViewLoading(true);
    try {
      const sub = await onLoadSubcolecoes(rel.id);
      setViewSub(sub);
    } finally {
      setViewLoading(false);
    }
  };

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => handleCopyMobileLink(modoForm ? missaoId : undefined)}
        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
      >
        {copiedLink ? (
          <Check className="w-3.5 h-3.5 text-emerald-700" />
        ) : (
          <Link2 className="w-3.5 h-3.5" />
        )}
        <span>{copiedLink ? 'Link Mobile Copiado' : 'Copiar Link Mobile'}</span>
      </button>
      {onAbrirRelatorioCampo && (
        <button
          type="button"
          onClick={() => onAbrirRelatorioCampo(modoForm ? missaoId || undefined : undefined)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Abrir Modo Campo</span>
        </button>
      )}
      {!modoForm ? (
        <button
          type="button"
          onClick={() => iniciarNovoFormulario()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Preencher Relatório de Missão</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setModoForm(false)}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
        >
          Voltar aos Relatórios
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {modoForm ? 'Preenchimento de Relatório de Missão' : 'Relatórios de Missão Salvos'}
            </h2>
            <p className="text-xs text-slate-500">
              Formulário persistente com encarregado, componentes, frequência de egressos, conferência de material e fotos.
            </p>
          </div>
          {actionButtons}
        </div>
      ) : (
        <div className="no-print">
          <SectionHeader
            title="Relatório de Missão"
            subtitle="Formulário persistente com dados da missão, encarregado, componentes, frequência de egressos, serviço efetuado e conferência de material."
            action={actionButtons}
          />
        </div>
      )}

      {modoForm ? (
        <form onSubmit={handleSubmit} className="space-y-6 no-print">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          {/* 01. Dados da Missão e Encarregado */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              01. Dados da Missão, Horário e Encarregado
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Missão *</label>
                <select
                  required
                  value={missaoId}
                  onChange={(e) => handleMissaoChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Selecione a missão...</option>
                  {state.missoes.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.titulo} ({m.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dados da Missão (Local / Demanda) *
                </label>
                <input
                  type="text"
                  required
                  value={localDemanda}
                  onChange={(e) => setLocalDemanda(e.target.value)}
                  onBlur={() => setLocalDemanda((v) => normalizeTitleCase(v))}
                  placeholder="Ex.: Pavilhão B — Capina e limpeza de canaleta"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                <input
                  type="date"
                  required
                  value={dataExecucao}
                  onChange={(e) => setDataExecucao(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hora Inicial *
                </label>
                <input
                  type="time"
                  required
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Encarregado *
                </label>
                <select
                  value={encarregadoTipo}
                  onChange={(e) => {
                    const tipo = e.target.value as TipoPessoaOperacional;
                    setEncarregadoTipo(tipo);
                    setEncarregadoId(
                      tipo === 'servidor'
                        ? state.servidores[0]?.id || ''
                        : state.terceirizados[0]?.id || ''
                    );
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="servidor">Policial / Servidor</option>
                  <option value="terceirizado">Terceirizado</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Encarregado *
                </label>
                <select
                  required
                  value={encarregadoId}
                  onChange={(e) => setEncarregadoId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Selecione...</option>
                  {encarregadoTipo === 'servidor'
                    ? state.servidores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.qra} — {s.nome}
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

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Descrição do Serviço Efetuado / Executado *
              </label>
              <textarea
                required
                minLength={3}
                rows={4}
                value={descricaoServico}
                onChange={(e) => setDescricaoServico(e.target.value)}
                placeholder="Relate detalhadamente as atividades executadas, áreas atendidas e intercorrências..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* 02. Componentes (Policial ou Terceirizado) */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                02. Componentes (Policiais/Servidores ou Terceirizados)
              </h2>
              <div className="flex flex-wrap gap-2">
                <select
                  value={compTipo}
                  onChange={(e) => {
                    setCompTipo(e.target.value as TipoPessoaOperacional);
                    setCompPessoaId('');
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="servidor">Policial / Servidor</option>
                  <option value="terceirizado">Terceirizado</option>
                </select>
                <select
                  value={compPessoaId}
                  onChange={(e) => setCompPessoaId(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Selecionar componente...</option>
                  {compTipo === 'servidor'
                    ? state.servidores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.qra} — {s.nome}
                        </option>
                      ))
                    : state.terceirizados.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome} ({t.funcao})
                        </option>
                      ))}
                </select>
                <button
                  type="button"
                  onClick={addComponente}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  Adicionar
                </button>
              </div>
            </div>

            {componentes.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum componente adicional vinculado (apenas encarregado).
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {componentes.map((c, idx) => (
                  <div
                    key={`${c.tipo}_${c.pessoaId}`}
                    className="px-4 py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{c.nome}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        {c.tipo === 'servidor' ? 'Policial/Servidor' : 'Terceirizado'} ·{' '}
                        {c.identificacao}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setComponentes((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-slate-400 hover:text-rose-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 03. Frequência Egressos Designados */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  03. Frequência Egressos (Por Equipe + Inclusão Extraordinária)
                </h2>
                <p className="text-xs text-slate-500">
                  Carregue a equipe de trabalho e inclua egressos extras filtrando por nome ou CPF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={equipeEgressosId}
                  onChange={(e) => handleEquipeEgressosChange(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  title="Equipe de Trabalho"
                >
                  <option value="">Todas as equipes</option>
                  {state.equipesTrabalho.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={egressoSearch}
                  onChange={(e) => setEgressoSearch(e.target.value)}
                  placeholder="Inclusão extraordinária: filtrar por nome ou CPF..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <select
                value={egressoToAdd}
                onChange={(e) => setEgressoToAdd(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white sm:max-w-xs"
              >
                <option value="">
                  {egressosExtraFiltrados.length === 0
                    ? 'Nenhum egresso disponível no filtro'
                    : `Selecionar egresso (${egressosExtraFiltrados.length})...`}
                </option>
                {egressosExtraFiltrados.map((eg) => (
                  <option key={eg.id} value={eg.id}>
                    {eg.nome} {eg.cpf ? `(${eg.cpf})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addEgresso}
                disabled={!egressoToAdd}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap disabled:opacity-50"
              >
                Incluir Extra
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Egresso"
                      sortKey="egressoNome"
                      sortConfig={egressosSort.sortConfig}
                      onSort={egressosSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Presença"
                      sortKey="presente"
                      sortConfig={egressosSort.sortConfig}
                      onSort={egressosSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Avaliação"
                      sortKey="avaliacao"
                      sortConfig={egressosSort.sortConfig}
                      onSort={egressosSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Obs"
                      sortKey="obs"
                      sortConfig={egressosSort.sortConfig}
                      onSort={egressosSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <th className="px-4 py-2.5 font-medium text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {egressosSort.sortedItems.map((eg) => (
                    <tr key={eg.egressoId}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{eg.egressoNome}</td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEgressosList((prev) =>
                              prev.map((row) =>
                                row.egressoId === eg.egressoId
                                  ? { ...row, presente: !row.presente }
                                  : row
                              )
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                            eg.presente
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          {eg.presente && <Check className="w-3.5 h-3.5" />}
                          <span>{eg.presente ? 'Presente' : 'Falta'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        <StarRating
                          value={eg.avaliacao}
                          onChange={(r) =>
                            setEgressosList((prev) =>
                              prev.map((row) =>
                                row.egressoId === eg.egressoId ? { ...row, avaliacao: r } : row
                              )
                            )
                          }
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={eg.obs || ''}
                          onChange={(e) =>
                            setEgressosList((prev) =>
                              prev.map((row) =>
                                row.egressoId === eg.egressoId
                                  ? { ...row, obs: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="w-full min-w-[140px] px-2.5 py-1 text-xs border border-slate-200 rounded-md"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setEgressosList((prev) =>
                              prev.filter((row) => row.egressoId !== eg.egressoId)
                            )
                          }
                          className="p-1 text-slate-400 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {egressosList.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-5 text-center text-xs text-slate-500">
                        Nenhum egresso designado na atividade.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 04. Conferência de Material + Botão Pedido ao Estoque */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  04. Conferência de Material (Almoxarifado)
                </h2>
                <p className="text-xs text-slate-500">
                  Solicite materiais diretamente ao estoque ou adicione itens para conferência.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPedidoModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>Pedir Material do Estoque</span>
                </button>
                <select
                  value={matToAdd}
                  onChange={(e) => setMatToAdd(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-xs"
                >
                  <option value="">Adicionar item já retirado...</option>
                  {state.materiais.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.tombo ? `[${m.tombo}] ` : ''}
                      {m.nomeAbreviado}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addMaterial}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  Incluir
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
                      sortConfig={materiaisSort.sortConfig}
                      onSort={materiaisSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Qtd"
                      sortKey="quantidade"
                      sortConfig={materiaisSort.sortConfig}
                      onSort={materiaisSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Condição"
                      sortKey="condicao"
                      sortConfig={materiaisSort.sortConfig}
                      onSort={materiaisSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Conferido"
                      sortKey="conferido"
                      sortConfig={materiaisSort.sortConfig}
                      onSort={materiaisSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Obs"
                      sortKey="obs"
                      sortConfig={materiaisSort.sortConfig}
                      onSort={materiaisSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <th className="px-4 py-2.5 font-medium text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materiaisSort.sortedItems.map((mat, idx) => {
                    const hasDivergence =
                      typeof mat.quantidadePrevista === 'number' &&
                      mat.quantidade !== mat.quantidadePrevista;
                    return (
                      <React.Fragment key={`${mat.materialId}_${idx}`}>
                        <tr className={hasDivergence ? 'bg-amber-50/60' : undefined}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">{mat.nomeAbreviado}</div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              {mat.tombo && (
                                <span className="text-xs font-mono text-slate-500">{mat.tombo}</span>
                              )}
                              {typeof mat.quantidadePrevista === 'number' && (
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                  Previsto: {mat.quantidadePrevista}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="number"
                              min={0}
                              value={mat.quantidade}
                              onChange={(e) =>
                                setMateriaisList((prev) =>
                                  prev.map((row) =>
                                    row === mat
                                      ? { ...row, quantidade: Math.max(0, Number(e.target.value) || 0) }
                                      : row
                                  )
                                )
                              }
                              className={`w-20 px-2 py-1 text-xs font-mono border rounded-md ${
                                hasDivergence
                                  ? 'border-amber-400 bg-white text-amber-900'
                                  : 'border-slate-200'
                              }`}
                            />
                          </td>
                          <td className="px-4 py-2.5">
                            <select
                              value={mat.condicao}
                              onChange={(e) =>
                                setMateriaisList((prev) =>
                                  prev.map((row) =>
                                    row === mat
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
                                checked={mat.conferido}
                                onChange={(e) =>
                                  setMateriaisList((prev) =>
                                    prev.map((row) =>
                                      row === mat ? { ...row, conferido: e.target.checked } : row
                                    )
                                  )
                                }
                                className="rounded border-slate-300 text-emerald-700"
                              />
                              <span>Conferido</span>
                            </label>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              value={mat.obs || ''}
                              onChange={(e) =>
                                setMateriaisList((prev) =>
                                  prev.map((row) =>
                                    row === mat ? { ...row, obs: e.target.value } : row
                                  )
                                )
                              }
                              className="w-full min-w-[140px] px-2.5 py-1 text-xs border border-slate-200 rounded-md"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setMateriaisList((prev) => prev.filter((row) => row !== mat))
                              }
                              className="p-1 text-slate-400 hover:text-rose-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        {hasDivergence && (
                          <tr className="bg-amber-50/80">
                            <td colSpan={6} className="px-4 py-2.5 border-t border-amber-200">
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 whitespace-nowrap">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                  Divergência (previsto {mat.quantidadePrevista}, conferido {mat.quantidade}) — Justificativa *:
                                </span>
                                <input
                                  type="text"
                                  required
                                  minLength={3}
                                  value={mat.justificativaDivergencia || ''}
                                  onChange={(e) =>
                                    setMateriaisList((prev) =>
                                      prev.map((row) =>
                                        row === mat
                                          ? { ...row, justificativaDivergencia: e.target.value }
                                          : row
                                      )
                                    )
                                  }
                                  placeholder="Explique o motivo da quantidade divergente..."
                                  className="flex-1 px-2.5 py-1 text-xs bg-white border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {materiaisList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-5 text-center text-xs text-slate-500">
                        Nenhum material listado para conferência.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 05. Registro Fotográfico da Missão */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  05. Registro Fotográfico da Missão ({fotosList.length}/{FIELD_LIMITS.maxFotosRelatorio})
                </h2>
                <p className="text-xs text-slate-500">
                  As fotos são comprimidas automaticamente apenas para visualização no relatório; caso o gestor necessite de alta resolução, o encarregado envia posteriormente por outro meio.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                    compressingPhoto || fotosList.length >= FIELD_LIMITS.maxFotosRelatorio
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{compressingPhoto ? 'Comprimindo...' : 'Capturar Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={compressingPhoto || fotosList.length >= FIELD_LIMITS.maxFotosRelatorio}
                    onChange={(e) => {
                      handleAddFotos(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                    compressingPhoto || fotosList.length >= FIELD_LIMITS.maxFotosRelatorio
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Selecionar da Galeria</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={compressingPhoto || fotosList.length >= FIELD_LIMITS.maxFotosRelatorio}
                    onChange={(e) => {
                      handleAddFotos(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {photoError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {photoError}
              </div>
            )}

            {fotosList.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
                Nenhuma foto anexada ao relatório.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {fotosList.map((foto, idx) => (
                  <div
                    key={foto.id}
                    className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 flex flex-col"
                  >
                    <div className="relative aspect-video bg-slate-200 overflow-hidden">
                      <img
                        src={foto.imagemData}
                        alt={foto.legenda || `Registro fotográfico ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFotosList((prev) => prev.filter((item) => item.id !== foto.id))
                        }
                        className="absolute top-2 right-2 p-1.5 rounded-md bg-white/90 text-rose-700 hover:bg-white shadow-sm"
                        title="Remover foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-3 space-y-2 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={foto.momento || 'Geral'}
                          onChange={(e) =>
                            setFotosList((prev) =>
                              prev.map((item) =>
                                item.id === foto.id
                                  ? { ...item, momento: e.target.value as MomentoFotoMissao }
                                  : item
                              )
                            )
                          }
                          className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          {MOMENTOS_FOTO.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                        <span className="text-[11px] font-mono text-slate-500">
                          {foto.registradoEm || '—'}
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={200}
                        value={foto.legenda || ''}
                        onChange={(e) =>
                          setFotosList((prev) =>
                            prev.map((item) =>
                              item.id === foto.id ? { ...item, legenda: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Legenda da foto (opcional)..."
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setModoForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              <FileText className="w-4 h-4" />
              <span>{saving ? 'Salvando Relatório...' : 'Salvar Relatório de Missão'}</span>
            </button>
          </div>

          <PedidoMaterialModal
            open={pedidoModalOpen}
            onClose={() => setPedidoModalOpen(false)}
            state={state}
            missaoId={selectedMissao?.id}
            missaoTitulo={selectedMissao?.titulo}
            onConfirmPedido={onMovimentarEstoque}
            onMaterialVinculado={(item) => {
              setMateriaisList((prev) => [
                ...prev,
                {
                  materialId: item.materialId,
                  tombo: item.tombo,
                  nomeAbreviado: item.nomeAbreviado,
                  quantidade: item.quantidade,
                  condicao: 'Em Uso',
                  conferido: true,
                  justificativaDivergencia: '',
                  obs: 'Solicitado via Relatório de Missão',
                },
              ]);
            }}
          />
        </form>
      ) : state.relatoriosMissao.length === 0 ? (
        <EmptyState
          title="Nenhum relatório de missão salvo"
          description="Preencha o relatório de execução de missão com encarregado, equipe, frequência de egressos e conferência de material."
          actionLabel="Preencher Primeiro Relatório"
          onAction={() => iniciarNovoFormulario()}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Data / Hora"
                    sortKey="data"
                    sortConfig={relatoriosSort.sortConfig}
                    onSort={relatoriosSort.toggleSort}
                  />
                  <SortableTh
                    label="Missão / Local"
                    sortKey="missao"
                    sortConfig={relatoriosSort.sortConfig}
                    onSort={relatoriosSort.toggleSort}
                  />
                  <SortableTh
                    label="Encarregado"
                    sortKey="encarregado"
                    sortConfig={relatoriosSort.sortConfig}
                    onSort={relatoriosSort.toggleSort}
                  />
                  <SortableTh
                    label="Comp. / Egr. / Mat. / Fotos"
                    sortKey="resumo"
                    sortConfig={relatoriosSort.sortConfig}
                    onSort={relatoriosSort.toggleSort}
                    align="right"
                  />
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {relatoriosSort.sortedItems.map((rel) => (
                  <tr key={rel.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      <div>{formatDateBR(rel.data)}</div>
                      <div className="text-slate-500">Início {rel.horaInicio}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900">{rel.missaoTitulo}</span>
                        {rel.status === 'Rascunho' && (
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            Rascunho em campo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{rel.localDemanda || 'Local não informado'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{rel.encarregadoNome}</div>
                      <div className="text-xs text-slate-500">
                        {rel.encarregadoTipo === 'servidor' ? 'Policial / Servidor' : 'Terceirizado'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {rel.qtdComponentes} / {rel.qtdEgressos} / {rel.qtdMateriais} / {rel.qtdFotos ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => abrirVisualizacao(rel)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md mr-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Abrir / Imprimir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete('relatoriosMissao', rel.id)}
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

      {/* Modal de Visualização / Impressão do Relatório de Missão */}
      <Modal
        open={Boolean(viewRelatorio)}
        title={`Relatório de Missão — ${viewRelatorio?.missaoTitulo || ''}`}
        onClose={() => setViewRelatorio(null)}
        maxWidth="max-w-4xl"
      >
        {viewLoading || !viewRelatorio ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Carregando relatório completo...
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Relatório</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg p-5 space-y-4">
              {viewRelatorio.status === 'Rascunho' && (
                <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Rascunho em preenchimento contínuo pelo encarregado em campo (ainda não finalizado).
                </div>
              )}
              <div className="border-b border-slate-200 pb-3">
                <div className="text-xs font-semibold text-slate-500">GESTOR CEMAN — RELATÓRIO OFICIAL DE MISSÃO</div>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {viewRelatorio.missaoTitulo}
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-700">Local / Demanda:</span>{' '}
                  {viewRelatorio.localDemanda || '—'}
                </div>
                <div className="font-mono tabular-nums">
                  <span className="font-semibold text-slate-700 font-sans">Data / Hora Início:</span>{' '}
                  {formatDateBR(viewRelatorio.data)} às {viewRelatorio.horaInicio}
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Encarregado:</span>{' '}
                  {viewRelatorio.encarregadoNome} (
                  {viewRelatorio.encarregadoTipo === 'servidor'
                    ? 'Policial / Servidor'
                    : 'Terceirizado'}
                  )
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="font-semibold text-slate-700">Descrição do Serviço Executado:</div>
                <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                  {viewRelatorio.descricaoServico || 'Ainda sem descrição registrada.'}
                </p>
              </div>
            </div>

            {viewSub && (
              <>
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Componentes ({viewSub.componentes.length})
                  </h4>
                  {viewSub.componentes.length === 0 ? (
                    <p className="text-xs text-slate-500">Sem componentes adicionais.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                      {viewSub.componentes.map((c) => (
                        <div key={c.id} className="px-3 py-2 flex justify-between">
                          <span className="font-medium text-slate-900">{c.nome}</span>
                          <span className="text-slate-500">
                            {c.tipo === 'servidor' ? 'Policial/Servidor' : 'Terceirizado'} ·{' '}
                            {c.identificacao}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Frequência de Egressos ({viewSub.egressos.length})
                  </h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <SortableTh
                            label="Egresso"
                            sortKey="egressoNome"
                            sortConfig={viewEgressosSort.sortConfig}
                            onSort={viewEgressosSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Presença"
                            sortKey="presente"
                            sortConfig={viewEgressosSort.sortConfig}
                            onSort={viewEgressosSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Avaliação"
                            sortKey="avaliacao"
                            sortConfig={viewEgressosSort.sortConfig}
                            onSort={viewEgressosSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Obs"
                            sortKey="obs"
                            sortConfig={viewEgressosSort.sortConfig}
                            onSort={viewEgressosSort.toggleSort}
                            className="px-3 py-2"
                          />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewEgressosSort.sortedItems.map((e) => (
                          <tr key={e.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">{e.egressoNome}</td>
                            <td className="px-3 py-2">{e.presente ? 'Presente' : 'Falta'}</td>
                            <td className="px-3 py-2">
                              <StarRating value={e.avaliacao} readOnly />
                            </td>
                            <td className="px-3 py-2 text-slate-600">{e.obs || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Conferência de Material — Almoxarifado ({viewSub.materiais.length})
                  </h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <SortableTh
                            label="Material"
                            sortKey="nomeAbreviado"
                            sortConfig={viewMateriaisSort.sortConfig}
                            onSort={viewMateriaisSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Qtd"
                            sortKey="quantidade"
                            sortConfig={viewMateriaisSort.sortConfig}
                            onSort={viewMateriaisSort.toggleSort}
                            align="right"
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Condição"
                            sortKey="condicao"
                            sortConfig={viewMateriaisSort.sortConfig}
                            onSort={viewMateriaisSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Status"
                            sortKey="conferido"
                            sortConfig={viewMateriaisSort.sortConfig}
                            onSort={viewMateriaisSort.toggleSort}
                            className="px-3 py-2"
                          />
                          <SortableTh
                            label="Obs"
                            sortKey="obs"
                            sortConfig={viewMateriaisSort.sortConfig}
                            onSort={viewMateriaisSort.toggleSort}
                            className="px-3 py-2"
                          />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewMateriaisSort.sortedItems.map((m) => (
                          <tr key={m.id}>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              <div>
                                {m.nomeAbreviado} {m.tombo ? `(${m.tombo})` : ''}
                              </div>
                              {typeof m.quantidadePrevista === 'number' && (
                                <div className="text-[11px] font-mono text-slate-500">
                                  Previsto: {m.quantidadePrevista}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.quantidade}
                            </td>
                            <td className="px-3 py-2">{m.condicao}</td>
                            <td className="px-3 py-2">{m.conferido ? 'Conferido' : 'Pendente'}</td>
                            <td className="px-3 py-2 text-slate-600">
                              {m.justificativaDivergencia && (
                                <div className="text-amber-800 font-medium">
                                  Divergência: {m.justificativaDivergencia}
                                </div>
                              )}
                              {m.obs || (!m.justificativaDivergencia ? '—' : '')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-700">
                    Registro Fotográfico ({viewSub.fotos.length})
                  </h4>
                  {viewSub.fotos.length === 0 ? (
                    <p className="text-xs text-slate-500">Sem registros fotográficos anexados.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {viewSub.fotos.map((foto, idx) => (
                        <div
                          key={foto.id}
                          className="border border-slate-200 rounded-lg overflow-hidden bg-white break-inside-avoid"
                        >
                          <div className="aspect-video bg-slate-100 overflow-hidden">
                            <img
                              src={foto.imagemData}
                              alt={foto.legenda || `Foto ${idx + 1} da missão`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-2.5 text-xs space-y-1">
                            <div className="flex items-center justify-between text-slate-600">
                              <span className="font-semibold text-slate-800">
                                {foto.momento || 'Geral'}
                              </span>
                              <span className="font-mono text-[11px]">
                                {foto.registradoEm || '—'}
                              </span>
                            </div>
                            {foto.legenda && (
                              <p className="text-slate-700">{foto.legenda}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
