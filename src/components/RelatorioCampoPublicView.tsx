import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Cloud,
  CloudOff,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  Minus,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { CemanState } from '../hooks/useCemanData';
import { db } from '../lib/firebase';
import {
  clampString,
  compressReportPhotoToDataUrl,
  formatDateBR,
  generateId,
  getDisponiveis,
  hashCpfDigits,
  normalizeCpfDigits,
  normalizeTitleCase,
  nowTimeHHMM,
  todayIso,
} from '../lib/utils';
import {
  CONDICOES_MATERIAL,
  ConferenciaMaterialItem,
  CondicaoMaterial,
  EgressoCampo,
  EquipeTrabalho,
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
  ValidacaoCampo,
} from '../types/ceman';
import { PedidoMaterialModal } from './PedidoMaterialModal';

type DraftFotoItem = Omit<RelatorioFoto, 'createdBy'>;

interface LocalCampoDraftPayload {
  missaoId: string;
  encarregadoId: string;
  localDemanda: string;
  dataExecucao: string;
  horaInicio: string;
  descricaoServico: string;
  equipeSelecionadaId: string;
  componentes: Omit<RelatorioComponente, 'id' | 'createdBy'>[];
  egressosList: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[];
  materiaisList: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[];
  fotosList: DraftFotoItem[];
  updatedAtMs: number;
}

const MOMENTOS_FOTO: MomentoFotoMissao[] = ['Antes', 'Durante', 'Depois', 'Geral'];

function buildLocalDraftKey(missaoId: string, encarregadoId: string): string {
  return `ceman_campo_draft_${missaoId}_${encarregadoId}`;
}

function formatTimeFromMs(ms: number): string {
  const d = new Date(ms);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

interface RelatorioCampoPublicViewProps {
  state: CemanState;
  initialMissaoId?: string;
  canReturnToPanel: boolean;
  onBackToApp?: () => void;
  onValidarPessoa: (
    tipo: TipoPessoaOperacional,
    codigo: string
  ) => Promise<ValidacaoCampo | null>;
  onLoadRascunho: (
    missaoId: string,
    encarregadoId: string,
    campoActorId?: string
  ) => Promise<{
    draftId: string;
    relatorio: RelatorioMissao;
    componentes: RelatorioComponente[];
    egressos: FrequenciaEgressoItem[];
    materiais: ConferenciaMaterialItem[];
    fotos: RelatorioFoto[];
  } | null>;
  onSaveRascunho: (params: {
    missao: Missao;
    localDemanda: string;
    dataExecucao: string;
    horaInicio: string;
    encarregadoTipo: TipoPessoaOperacional;
    encarregadoId: string;
    encarregadoNome: string;
    descricaoServico: string;
    componentes: (Omit<RelatorioComponente, 'id' | 'createdBy'> & { id?: string })[];
    egressos: (Omit<FrequenciaEgressoItem, 'id' | 'createdBy'> & { id?: string })[];
    materiais: (Omit<ConferenciaMaterialItem, 'id' | 'createdBy'> & { id?: string })[];
    fotos: (Omit<RelatorioFoto, 'id' | 'createdBy'> & { id: string })[];
    campoActorId?: string;
  }) => Promise<unknown>;
  onDiscardRascunho: (
    missaoId: string,
    encarregadoId: string,
    campoActorId?: string
  ) => Promise<void>;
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
    campoActorId?: string;
    limparRascunho?: boolean;
  }) => Promise<string | undefined>;
  onMovimentarEstoque: (params: {
    material: Material;
    tipoMovimentacao: TipoMovimentacaoEstoque;
    quantidade: number;
    motivo: string;
    missaoId?: string;
    responsavelNome: string;
    dataMovimentacao: string;
    campoActorId?: string;
  }) => Promise<void>;
}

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

export function RelatorioCampoPublicView({
  state,
  initialMissaoId,
  canReturnToPanel,
  onBackToApp,
  onValidarPessoa,
  onLoadRascunho,
  onSaveRascunho,
  onDiscardRascunho,
  onSaveRelatorio,
  onMovimentarEstoque,
}: RelatorioCampoPublicViewProps) {
  const { user, isAdmin, isAuthorized, logout } = useAuth();
  const canReadAll = Boolean(user && (isAdmin || isAuthorized));

  // Etapa de identificação em campo (funciona em guia anônima sem login Google)
  const [tipoPessoa, setTipoPessoa] = useState<TipoPessoaOperacional>('servidor');
  const [codigoInput, setCodigoInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [validatedPerson, setValidatedPerson] = useState<ValidacaoCampo | null>(null);

  // Dados operacionais carregados para campo (não-PII para acesso anônimo)
  const [campoLoading, setCampoLoading] = useState(false);
  const [campoError, setCampoError] = useState('');
  const [missoesDisponiveis, setMissoesDisponiveis] = useState<Missao[]>([]);
  const [egressosCampo, setEgressosCampo] = useState<EgressoCampo[]>([]);
  const [materiaisDisponiveis, setMateriaisDisponiveis] = useState<Material[]>([]);
  const [equipesLista, setEquipesLista] = useState<EquipeTrabalho[]>([]);
  const [equipesMap, setEquipesMap] = useState<Record<string, EquipeTrabalho>>({});

  // Estado do formulário mobile
  const [missaoId, setMissaoId] = useState(initialMissaoId || '');
  const [localDemanda, setLocalDemanda] = useState('');
  const [dataExecucao, setDataExecucao] = useState(todayIso());
  const [horaInicio, setHoraInicio] = useState(nowTimeHHMM());
  const [encarregadoInfo, setEncarregadoInfo] = useState<{
    tipo: TipoPessoaOperacional;
    pessoaId: string;
    nomeExibicao: string;
  } | null>(null);
  const [trocandoEncarregado, setTrocandoEncarregado] = useState(false);
  const [encTipoLookup, setEncTipoLookup] = useState<TipoPessoaOperacional>('servidor');
  const [encCodigoLookup, setEncCodigoLookup] = useState('');
  const [encLookupError, setEncLookupError] = useState('');

  const [descricaoServico, setDescricaoServico] = useState('');

  // Componentes adicionais
  const [componentes, setComponentes] = useState<
    Omit<RelatorioComponente, 'id' | 'createdBy'>[]
  >([]);
  const [compTipoLookup, setCompTipoLookup] = useState<TipoPessoaOperacional>('servidor');
  const [compCodigoLookup, setCompCodigoLookup] = useState('');
  const [compLookupError, setCompLookupError] = useState('');
  const [compQuickSelect, setCompQuickSelect] = useState('');

  // Frequência de egressos por Equipe de Trabalho + inclusão extraordinária manual (Nome ou CPF)
  const [equipeSelecionadaId, setEquipeSelecionadaId] = useState('');
  const [egressosList, setEgressosList] = useState<
    Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[]
  >([]);
  const [extraordinarioBusca, setExtraordinarioBusca] = useState('');
  const [extraordinarioCpfHash, setExtraordinarioCpfHash] = useState('');

  // Conferência de material
  const [materiaisList, setMateriaisList] = useState<
    Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[]
  >([]);
  const [matToAdd, setMatToAdd] = useState('');
  const [pedidoModalOpen, setPedidoModalOpen] = useState(false);

  // Registro fotográfico comprimido
  const [fotosList, setFotosList] = useState<DraftFotoItem[]>([]);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Estado de salvamento contínuo (local + nuvem)
  const [syncState, setSyncState] = useState<'idle' | 'local' | 'syncing' | 'synced' | 'offline'>('idle');
  const [lastSyncTime, setLastSyncTime] = useState('');
  const [draftResumedMsg, setDraftResumedMsg] = useState('');
  const [loadingDraft, setLoadingDraft] = useState(false);
  const skipAutosaveRef = useRef(false);
  const lastSavedSignatureRef = useRef('');

  // Envio
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [savedProtocolId, setSavedProtocolId] = useState<string | null>(null);

  // Hash reativo quando o operador digita os 11 dígitos de um CPF na busca extraordinária
  useEffect(() => {
    const digits = normalizeCpfDigits(extraordinarioBusca);
    if (digits.length !== 11) {
      setExtraordinarioCpfHash('');
      return;
    }
    let active = true;
    hashCpfDigits(digits).then((h) => {
      if (active) setExtraordinarioCpfHash(h);
    });
    return () => {
      active = false;
    };
  }, [extraordinarioBusca]);

  const loadFieldCatalogs = useCallback(async () => {
    setCampoLoading(true);
    setCampoError('');
    try {
      if (canReadAll && state.missoes.length > 0) {
        const sortedMissoes = [...state.missoes].sort((a, b) =>
          (b.dataPedido || '').localeCompare(a.dataPedido || '')
        );
        setMissoesDisponiveis(sortedMissoes);
        setEgressosCampo(
          state.egressos.map((e) => ({
            id: e.id,
            egressoId: e.id,
            nome: e.nome,
            regime: e.regime,
            equipeTrabalhoId: e.equipeTrabalhoId || '',
            cpfMascarado: e.cpf,
            campoVisivel: true,
            createdBy: e.createdBy,
          }))
        );
        setMateriaisDisponiveis(state.materiais.filter((m) => getDisponiveis(m) > 0));
        const sortedEquipes = [...state.equipesTrabalho].sort((a, b) =>
          a.nome.localeCompare(b.nome)
        );
        setEquipesLista(sortedEquipes);
        const map: Record<string, EquipeTrabalho> = {};
        sortedEquipes.forEach((eq) => {
          map[eq.id] = eq;
        });
        setEquipesMap(map);
        return;
      }

      // Consultas compatíveis com guia anônima / sem login Google (somente dados não-PII)
      const [misSnap, eqSnap, egSnap, matSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'missoes'),
            where('status', 'in', ['Solicitada', 'Em Andamento', 'Finalizada']),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'equipesTrabalho'),
            where('nome', '>=', ''),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'egressosCampo'),
            where('campoVisivel', '==', true),
            limit(200)
          )
        ),
        getDocs(
          query(
            collection(db, 'materiais'),
            where('condicao', '==', 'Disponível'),
            limit(200)
          )
        ),
      ]);

      const missoes = misSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Missao, 'id'>) }) as Missao)
        .sort((a, b) => (b.dataPedido || '').localeCompare(a.dataPedido || ''));

      if (initialMissaoId && !missoes.some((m) => m.id === initialMissaoId)) {
        try {
          const singleSnap = await getDoc(doc(db, 'missoes', initialMissaoId));
          if (singleSnap.exists()) {
            missoes.unshift({
              id: singleSnap.id,
              ...(singleSnap.data() as Omit<Missao, 'id'>),
            });
          }
        } catch {
          // Ignora se missão não existir
        }
      }

      const eqList = eqSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<EquipeTrabalho, 'id'>) }) as EquipeTrabalho)
        .sort((a, b) => a.nome.localeCompare(b.nome));
      const eqMap: Record<string, EquipeTrabalho> = {};
      eqList.forEach((eq) => {
        eqMap[eq.id] = eq;
      });

      setMissoesDisponiveis(missoes);
      setEquipesLista(eqList);
      setEquipesMap(eqMap);
      setEgressosCampo(
        egSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<EgressoCampo, 'id'>) }) as EgressoCampo)
          .sort((a, b) => a.nome.localeCompare(b.nome))
      );
      setMateriaisDisponiveis(
        matSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Material, 'id'>) }) as Material)
          .filter((m) => getDisponiveis(m) > 0)
          .sort((a, b) => a.nomeAbreviado.localeCompare(b.nomeAbreviado))
      );
    } catch (err) {
      setCampoError(
        err instanceof Error ? err.message : 'Não foi possível carregar dados operacionais.'
      );
    } finally {
      setCampoLoading(false);
    }
  }, [canReadAll, state.missoes, state.egressos, state.materiais, state.equipesTrabalho, initialMissaoId]);

  // Carrega catálogos imediatamente (mesmo sem login) para identificar a missão e seu encarregado
  useEffect(() => {
    loadFieldCatalogs();
  }, [loadFieldCatalogs]);

  const selectedMissao = useMemo(
    () => missoesDisponiveis.find((m) => m.id === missaoId) || null,
    [missoesDisponiveis, missaoId]
  );

  // Sincroniza categoria padrão de validação caso a missão já tenha encarregado designado
  useEffect(() => {
    if (!validatedPerson && selectedMissao?.encarregadoTipo) {
      setTipoPessoa(selectedMissao.encarregadoTipo);
    }
  }, [selectedMissao?.encarregadoTipo, validatedPerson]);

  const applyEgressosFromEquipe = useCallback(
    (teamId: string) => {
      if (egressosCampo.length === 0) {
        setEgressosList([]);
        return;
      }
      const filtered = teamId
        ? egressosCampo.filter((eg) => eg.equipeTrabalhoId === teamId)
        : egressosCampo;
      setEgressosList(
        filtered.map((eg) => ({
          egressoId: eg.egressoId || eg.id,
          egressoNome: eg.nome,
          presente: true,
          avaliacao: 5,
          obs: '',
        }))
      );
    },
    [egressosCampo]
  );

  // Inicializa missão alvo, equipe, egressos e materiais previstos ao carregar
  useEffect(() => {
    if (missoesDisponiveis.length === 0) return;
    let target = missoesDisponiveis.find((m) => m.id === (missaoId || initialMissaoId));
    if (!target) {
      target =
        missoesDisponiveis.find((m) => m.status === 'Em Andamento') || missoesDisponiveis[0];
    }
    if (target && target.id !== missaoId) {
      setMissaoId(target.id);
      setLocalDemanda(
        target.local || `${target.solicitante}${target.suite ? ` (${target.suite})` : ''}`
      );
      setEquipeSelecionadaId(target.equipeTrabalhoId || '');
      setMateriaisList(buildMateriaisFromMission(target));
    } else if (target) {
      if (!localDemanda) {
        setLocalDemanda(
          target.local || `${target.solicitante}${target.suite ? ` (${target.suite})` : ''}`
        );
      }
      if (!equipeSelecionadaId && target.equipeTrabalhoId) {
        setEquipeSelecionadaId(target.equipeTrabalhoId);
      }
      if (materiaisList.length === 0 && target.materiaisPrevistos?.length) {
        setMateriaisList(buildMateriaisFromMission(target));
      }
    }
  }, [missoesDisponiveis, initialMissaoId]);

  useEffect(() => {
    if (egressosCampo.length > 0 && egressosList.length === 0 && validatedPerson) {
      applyEgressosFromEquipe(equipeSelecionadaId || selectedMissao?.equipeTrabalhoId || '');
    }
  }, [
    egressosCampo.length,
    egressosList.length,
    validatedPerson,
    equipeSelecionadaId,
    selectedMissao?.equipeTrabalhoId,
    applyEgressosFromEquipe,
  ]);

  const hydrateDraftIfAvailable = useCallback(
    async (targetMissao: Missao | null, encId: string, campoActorId?: string) => {
      if (!targetMissao || !encId) return;
      setLoadingDraft(true);
      try {
        const localKey = buildLocalDraftKey(targetMissao.id, encId);
        let localDraft: LocalCampoDraftPayload | null = null;
        try {
          const raw = window.localStorage.getItem(localKey);
          if (raw) {
            localDraft = JSON.parse(raw) as LocalCampoDraftPayload;
          }
        } catch {
          localDraft = null;
        }

        const cloudDraft = await onLoadRascunho(targetMissao.id, encId, campoActorId);
        let cloudUpdatedMs = 0;
        if (cloudDraft?.relatorio?.updatedAt) {
          const ua = cloudDraft.relatorio.updatedAt as { toMillis?: () => number; seconds?: number };
          if (typeof ua.toMillis === 'function') {
            cloudUpdatedMs = ua.toMillis();
          } else if (typeof ua.seconds === 'number') {
            cloudUpdatedMs = ua.seconds * 1000;
          }
        }

        const useLocal =
          Boolean(localDraft) && (!cloudDraft || (localDraft?.updatedAtMs || 0) > cloudUpdatedMs);

        skipAutosaveRef.current = true;

        if (useLocal && localDraft) {
          setLocalDemanda(
            localDraft.localDemanda ||
              targetMissao.local ||
              `${targetMissao.solicitante}${targetMissao.suite ? ` (${targetMissao.suite})` : ''}`
          );
          setDataExecucao(localDraft.dataExecucao || todayIso());
          setHoraInicio(localDraft.horaInicio || nowTimeHHMM());
          setDescricaoServico(localDraft.descricaoServico || '');
          setEquipeSelecionadaId(
            localDraft.equipeSelecionadaId ?? (targetMissao.equipeTrabalhoId || '')
          );
          setComponentes(localDraft.componentes || []);
          setEgressosList(localDraft.egressosList || []);
          setMateriaisList(
            localDraft.materiaisList && localDraft.materiaisList.length > 0
              ? localDraft.materiaisList
              : buildMateriaisFromMission(targetMissao)
          );
          setFotosList(localDraft.fotosList || []);
          const hhmm = formatTimeFromMs(localDraft.updatedAtMs);
          setLastSyncTime(hhmm);
          setSyncState(cloudDraft ? 'synced' : 'local');
          setDraftResumedMsg(`Rascunho retomado automaticamente (salvo às ${hhmm}).`);
          return;
        }

        if (cloudDraft) {
          setLocalDemanda(
            cloudDraft.relatorio.localDemanda ||
              targetMissao.local ||
              `${targetMissao.solicitante}${targetMissao.suite ? ` (${targetMissao.suite})` : ''}`
          );
          setDataExecucao(cloudDraft.relatorio.data || todayIso());
          setHoraInicio(cloudDraft.relatorio.horaInicio || nowTimeHHMM());
          setDescricaoServico(cloudDraft.relatorio.descricaoServico || '');
          setComponentes(
            cloudDraft.componentes.map(({ tipo, pessoaId, nome, identificacao }) => ({
              tipo,
              pessoaId,
              nome,
              identificacao,
            }))
          );
          setEgressosList(
            cloudDraft.egressos.map(({ egressoId, egressoNome, presente, avaliacao, obs }) => ({
              egressoId,
              egressoNome,
              presente,
              avaliacao,
              obs: obs || '',
            }))
          );
          setMateriaisList(
            cloudDraft.materiais.length > 0
              ? cloudDraft.materiais.map(
                  ({
                    materialId,
                    tombo,
                    nomeAbreviado,
                    quantidadePrevista,
                    quantidade,
                    condicao,
                    conferido,
                    justificativaDivergencia,
                    obs,
                  }) => ({
                    materialId,
                    tombo,
                    nomeAbreviado,
                    quantidadePrevista,
                    quantidade,
                    condicao,
                    conferido,
                    justificativaDivergencia: justificativaDivergencia || '',
                    obs: obs || '',
                  })
                )
              : buildMateriaisFromMission(targetMissao)
          );
          setFotosList(
            cloudDraft.fotos.map(({ id, imagemData, legenda, momento, registradoEm }) => ({
              id,
              imagemData,
              legenda: legenda || '',
              momento: momento || 'Geral',
              registradoEm: registradoEm || '',
            }))
          );
          const hhmm = cloudUpdatedMs ? formatTimeFromMs(cloudUpdatedMs) : nowTimeHHMM();
          setLastSyncTime(hhmm);
          setSyncState('synced');
          setDraftResumedMsg(`Rascunho em nuvem retomado (última edição às ${hhmm}).`);
          return;
        }

        // Nenhum rascunho prévio: inicializa padrão da missão
        const nextTeam = targetMissao.equipeTrabalhoId || '';
        setEquipeSelecionadaId(nextTeam);
        applyEgressosFromEquipe(nextTeam);
        setMateriaisList(buildMateriaisFromMission(targetMissao));
        setFotosList([]);
        setComponentes([]);
        setDescricaoServico('');
        setDraftResumedMsg('');
        setSyncState('idle');
      } finally {
        setLoadingDraft(false);
        setTimeout(() => {
          skipAutosaveRef.current = false;
        }, 120);
      }
    },
    [onLoadRascunho, applyEgressosFromEquipe]
  );

  const handleMissaoChange = (newId: string) => {
    setMissaoId(newId);
    const m = missoesDisponiveis.find((item) => item.id === newId) || null;
    if (m) {
      setLocalDemanda(m.local || `${m.solicitante}${m.suite ? ` (${m.suite})` : ''}`);
      if (validatedPerson && encarregadoInfo) {
        const actor = user ? undefined : `campo_${encarregadoInfo.pessoaId}`;
        hydrateDraftIfAvailable(m, encarregadoInfo.pessoaId, actor);
      } else {
        const nextTeam = m.equipeTrabalhoId || '';
        setEquipeSelecionadaId(nextTeam);
        applyEgressosFromEquipe(nextTeam);
        setMateriaisList(buildMateriaisFromMission(m));
      }
    }
  };

  const handleEquipeChange = (newTeamId: string) => {
    setEquipeSelecionadaId(newTeamId);
    applyEgressosFromEquipe(newTeamId);
  };

  const handleValidarAcessoCampo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoInput.trim()) {
      setValidationError(
        tipoPessoa === 'servidor'
          ? 'Informe sua Matrícula funcional.'
          : 'Informe seu CPF cadastrado.'
      );
      return;
    }

    setValidating(true);
    setValidationError('');
    try {
      const res = await onValidarPessoa(tipoPessoa, codigoInput);
      if (!res) {
        setValidationError(
          tipoPessoa === 'servidor'
            ? 'Matrícula não localizada no cadastro de Servidores do CEMAN.'
            : 'CPF não localizado no cadastro de Terceirizados do CEMAN.'
        );
        return;
      }
      if (!res.ativo) {
        setValidationError(
          'Cadastro localizado, mas sua situação funcional não está Ativa no momento.'
        );
        return;
      }
      if (selectedMissao?.encarregadoId && res.pessoaId !== selectedMissao.encarregadoId) {
        setValidationError(
          `Este documento pertence a ${res.nomeExibicao}, mas o encarregado designado para esta missão é ${
            selectedMissao.encarregadoNome || 'outro profissional'
          }.`
        );
        return;
      }

      setValidatedPerson(res);
      setEncarregadoInfo({
        tipo: res.tipo,
        pessoaId: res.pessoaId,
        nomeExibicao: res.nomeExibicao,
      });
      if (selectedMissao) {
        await hydrateDraftIfAvailable(
          selectedMissao,
          res.pessoaId,
          user ? undefined : `campo_${res.pessoaId}`
        );
      }
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Erro ao validar identificação.'
      );
    } finally {
      setValidating(false);
    }
  };

  const handleLookupEncarregado = async () => {
    if (!encCodigoLookup.trim()) return;
    setEncLookupError('');
    const res = await onValidarPessoa(encTipoLookup, encCodigoLookup);
    if (!res) {
      setEncLookupError('Matrícula/CPF não encontrado no sistema.');
      return;
    }
    if (!res.ativo) {
      setEncLookupError('Cadastro inativo para designação como encarregado.');
      return;
    }
    setEncarregadoInfo({
      tipo: res.tipo,
      pessoaId: res.pessoaId,
      nomeExibicao: res.nomeExibicao,
    });
    setTrocandoEncarregado(false);
    setEncCodigoLookup('');
  };

  const handleAddComponenteByLookup = async () => {
    if (!compCodigoLookup.trim()) return;
    setCompLookupError('');
    const res = await onValidarPessoa(compTipoLookup, compCodigoLookup);
    if (!res) {
      setCompLookupError('Matrícula/CPF não encontrado.');
      return;
    }
    if (componentes.some((c) => c.pessoaId === res.pessoaId && c.tipo === res.tipo)) {
      setCompLookupError('Este integrante já foi adicionado.');
      return;
    }
    setComponentes((prev) => [
      ...prev,
      {
        tipo: res.tipo,
        pessoaId: res.pessoaId,
        nome: res.nomeExibicao,
        identificacao: res.identificacao,
      },
    ]);
    setCompCodigoLookup('');
  };

  const handleAddComponenteSelf = () => {
    if (!validatedPerson) return;
    if (
      componentes.some(
        (c) => c.pessoaId === validatedPerson.pessoaId && c.tipo === validatedPerson.tipo
      )
    ) {
      return;
    }
    setComponentes((prev) => [
      ...prev,
      {
        tipo: validatedPerson.tipo,
        pessoaId: validatedPerson.pessoaId,
        nome: validatedPerson.nomeExibicao,
        identificacao: validatedPerson.identificacao,
      },
    ]);
  };

  const handleAddComponenteFromSelect = (pessoaId: string) => {
    setCompQuickSelect('');
    if (!pessoaId) return;
    const srv = state.servidores.find((s) => s.id === pessoaId);
    if (srv) {
      if (componentes.some((c) => c.pessoaId === srv.id && c.tipo === 'servidor')) return;
      setComponentes((prev) => [
        ...prev,
        { tipo: 'servidor', pessoaId: srv.id, nome: srv.nome, identificacao: `QRA ${srv.qra}` },
      ]);
      return;
    }
    const terc = state.terceirizados.find((t) => t.id === pessoaId);
    if (terc) {
      if (componentes.some((c) => c.pessoaId === terc.id && c.tipo === 'terceirizado')) return;
      setComponentes((prev) => [
        ...prev,
        { tipo: 'terceirizado', pessoaId: terc.id, nome: terc.nome, identificacao: terc.funcao },
      ]);
    }
  };

  // Inclusão extraordinária manual filtrando por Nome ou CPF (com suporte anônimo via hash/máscara)
  const extraordinarioResultados = useMemo(() => {
    const qRaw = extraordinarioBusca.trim().toLowerCase();
    if (!qRaw) return [];
    const qDigits = normalizeCpfDigits(extraordinarioBusca);
    const jaNaLista = new Set(egressosList.map((e) => e.egressoId));

    return egressosCampo.filter((eg) => {
      const egId = eg.egressoId || eg.id;
      if (jaNaLista.has(egId)) return false;

      if (eg.nome.toLowerCase().includes(qRaw)) return true;

      if (qDigits.length === 11 && extraordinarioCpfHash && eg.cpfHash === extraordinarioCpfHash) {
        return true;
      }

      if (eg.cpfMascarado) {
        const maskedDigits = normalizeCpfDigits(eg.cpfMascarado);
        if (eg.cpfMascarado.toLowerCase().includes(qRaw)) return true;
        if (qDigits.length >= 2 && maskedDigits.includes(qDigits)) return true;
      }

      if (canReadAll) {
        const fullEgresso = state.egressos.find((x) => x.id === egId);
        if (fullEgresso && qDigits.length >= 3 && normalizeCpfDigits(fullEgresso.cpf).includes(qDigits)) {
          return true;
        }
      }

      return false;
    });
  }, [
    extraordinarioBusca,
    extraordinarioCpfHash,
    egressosCampo,
    egressosList,
    canReadAll,
    state.egressos,
  ]);

  const handleIncluirEgressoExtraordinario = (eg: EgressoCampo) => {
    const egId = eg.egressoId || eg.id;
    if (egressosList.some((item) => item.egressoId === egId)) return;
    setEgressosList((prev) => [
      ...prev,
      {
        egressoId: egId,
        egressoNome: eg.nome,
        presente: true,
        avaliacao: 5,
        obs: 'Inclusão extraordinária manual em campo',
      },
    ]);
    setExtraordinarioBusca('');
  };

  const addMaterial = () => {
    if (!matToAdd) return;
    const mat = materiaisDisponiveis.find((m) => m.id === matToAdd);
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

  const handleAddFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = FIELD_LIMITS.maxFotosRelatorio - fotosList.length;
    if (remainingSlots <= 0) {
      setPhotoError(`Limite máximo de ${FIELD_LIMITS.maxFotosRelatorio} fotos por relatório atingido.`);
      return;
    }

    setCompressingPhoto(true);
    setPhotoError('');
    try {
      const selected = files.slice(0, remainingSlots);
      const novas: DraftFotoItem[] = [];
      for (const file of selected) {
        const compressed = await compressReportPhotoToDataUrl(file);
        novas.push({
          id: generateId('foto'),
          imagemData: compressed,
          legenda: '',
          momento: 'Geral',
          registradoEm: nowTimeHHMM(),
        });
      }
      setFotosList((prev) => [...prev, ...novas]);
      if (files.length > remainingSlots) {
        setPhotoError(`Apenas ${remainingSlots} foto(s) adicionada(s) devido ao limite de ${FIELD_LIMITS.maxFotosRelatorio} fotos.`);
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const syncDraftToCloudNow = useCallback(async () => {
    if (!validatedPerson || !selectedMissao || !encarregadoInfo || savedProtocolId) return;
    const signature = JSON.stringify({
      m: selectedMissao.id,
      l: localDemanda,
      d: dataExecucao,
      h: horaInicio,
      desc: descricaoServico,
      eq: equipeSelecionadaId,
      c: componentes,
      eg: egressosList,
      mat: materiaisList,
      f: fotosList.map((f) => ({ id: f.id, leg: f.legenda, mom: f.momento })),
    });
    if (signature === lastSavedSignatureRef.current && syncState === 'synced') {
      return;
    }

    setSyncState('syncing');
    try {
      await onSaveRascunho({
        missao: selectedMissao,
        localDemanda: clampString(localDemanda, 200),
        dataExecucao,
        horaInicio,
        encarregadoTipo: encarregadoInfo.tipo,
        encarregadoId: encarregadoInfo.pessoaId,
        encarregadoNome: encarregadoInfo.nomeExibicao,
        descricaoServico: clampString(descricaoServico, FIELD_LIMITS.descricaoServico),
        componentes,
        egressos: egressosList,
        materiais: materiaisList,
        fotos: fotosList,
        campoActorId: user ? undefined : `campo_${encarregadoInfo.pessoaId}`,
      });
      lastSavedSignatureRef.current = signature;
      const hhmm = nowTimeHHMM();
      setLastSyncTime(hhmm);
      setSyncState('synced');
    } catch {
      setSyncState('offline');
    }
  }, [
    validatedPerson,
    selectedMissao,
    encarregadoInfo,
    savedProtocolId,
    localDemanda,
    dataExecucao,
    horaInicio,
    descricaoServico,
    equipeSelecionadaId,
    componentes,
    egressosList,
    materiaisList,
    fotosList,
    syncState,
    onSaveRascunho,
    user,
  ]);

  // Salvamento contínuo automático: localStorage imediato (250ms) + nuvem Firestore (1500ms)
  useEffect(() => {
    if (!validatedPerson || !selectedMissao || !encarregadoInfo || savedProtocolId) return;
    if (skipAutosaveRef.current || loadingDraft) return;

    const localKey = buildLocalDraftKey(selectedMissao.id, encarregadoInfo.pessoaId);
    const localTimer = setTimeout(() => {
      try {
        const payload: LocalCampoDraftPayload = {
          missaoId: selectedMissao.id,
          encarregadoId: encarregadoInfo.pessoaId,
          localDemanda,
          dataExecucao,
          horaInicio,
          descricaoServico,
          equipeSelecionadaId,
          componentes,
          egressosList,
          materiaisList,
          fotosList,
          updatedAtMs: Date.now(),
        };
        window.localStorage.setItem(localKey, JSON.stringify(payload));
        setSyncState((prev) => (prev === 'syncing' ? prev : 'local'));
      } catch {
        // Ignora se localStorage estiver indisponível
      }
    }, 250);

    const cloudTimer = setTimeout(() => {
      syncDraftToCloudNow();
    }, 1500);

    return () => {
      clearTimeout(localTimer);
      clearTimeout(cloudTimer);
    };
  }, [
    validatedPerson,
    selectedMissao,
    encarregadoInfo,
    savedProtocolId,
    loadingDraft,
    localDemanda,
    dataExecucao,
    horaInicio,
    descricaoServico,
    equipeSelecionadaId,
    componentes,
    egressosList,
    materiaisList,
    fotosList,
    syncDraftToCloudNow,
  ]);

  // Re-sincroniza automaticamente quando a conexão retornar em campo
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      if (syncState === 'offline' || syncState === 'local') {
        syncDraftToCloudNow();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [syncState, syncDraftToCloudNow]);

  const handleDescartarRascunho = async () => {
    if (!selectedMissao || !encarregadoInfo) return;
    skipAutosaveRef.current = true;
    try {
      try {
        window.localStorage.removeItem(buildLocalDraftKey(selectedMissao.id, encarregadoInfo.pessoaId));
      } catch {
        // Ignora
      }
      await onDiscardRascunho(
        selectedMissao.id,
        encarregadoInfo.pessoaId,
        user ? undefined : `campo_${encarregadoInfo.pessoaId}`
      );
      const nextTeam = selectedMissao.equipeTrabalhoId || '';
      setLocalDemanda(
        selectedMissao.local ||
          `${selectedMissao.solicitante}${selectedMissao.suite ? ` (${selectedMissao.suite})` : ''}`
      );
      setDataExecucao(todayIso());
      setHoraInicio(nowTimeHHMM());
      setDescricaoServico('');
      setComponentes([]);
      setEquipeSelecionadaId(nextTeam);
      applyEgressosFromEquipe(nextTeam);
      setMateriaisList(buildMateriaisFromMission(selectedMissao));
      setFotosList([]);
      setDraftResumedMsg('');
      setSyncState('idle');
      setLastSyncTime('');
      lastSavedSignatureRef.current = '';
    } finally {
      setTimeout(() => {
        skipAutosaveRef.current = false;
      }, 120);
    }
  };

  const handleResetAfterSuccess = () => {
    skipAutosaveRef.current = true;
    setSavedProtocolId(null);
    setDescricaoServico('');
    setComponentes([]);
    setMateriaisList(buildMateriaisFromMission(selectedMissao));
    setFotosList([]);
    setDataExecucao(todayIso());
    setHoraInicio(nowTimeHHMM());
    applyEgressosFromEquipe(equipeSelecionadaId || selectedMissao?.equipeTrabalhoId || '');
    setSubmitError('');
    setDraftResumedMsg('');
    setSyncState('idle');
    setLastSyncTime('');
    lastSavedSignatureRef.current = '';
    setTimeout(() => {
      skipAutosaveRef.current = false;
    }, 120);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMissao) {
      setSubmitError('Selecione a missão executada.');
      return;
    }
    if (!encarregadoInfo) {
      setSubmitError('Informe o encarregado responsável pela missão.');
      return;
    }
    const localNorm = normalizeTitleCase(localDemanda);
    if (localNorm.length < 2) {
      setSubmitError('Informe o local / demanda da missão.');
      return;
    }
    if (clampString(descricaoServico, FIELD_LIMITS.descricaoServico).length < 3) {
      setSubmitError('Descreva o serviço efetuado (mínimo 3 caracteres).');
      return;
    }

    for (const mat of materiaisList) {
      if (
        typeof mat.quantidadePrevista === 'number' &&
        mat.quantidade !== mat.quantidadePrevista &&
        clampString(mat.justificativaDivergencia, 500).length < 3
      ) {
        setSubmitError(
          `Informe a justificativa de divergência para "${mat.nomeAbreviado}" (previsto ${mat.quantidadePrevista}, informado ${mat.quantidade}).`
        );
        return;
      }
    }

    setSaving(true);
    setSubmitError('');
    try {
      const relId = await onSaveRelatorio({
        missao: selectedMissao,
        localDemanda: clampString(localNorm, 200),
        dataExecucao,
        horaInicio,
        encarregadoTipo: encarregadoInfo.tipo,
        encarregadoId: encarregadoInfo.pessoaId,
        encarregadoNome: encarregadoInfo.nomeExibicao,
        descricaoServico,
        componentes,
        egressos: egressosList,
        materiais: materiaisList,
        fotos: fotosList,
        campoActorId: user ? undefined : `campo_${encarregadoInfo.pessoaId}`,
        limparRascunho: true,
      });
      try {
        window.localStorage.removeItem(buildLocalDraftKey(selectedMissao.id, encarregadoInfo.pessoaId));
      } catch {
        // Ignora
      }
      setSavedProtocolId(relId || 'enviado');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao enviar relatório de campo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Cabeçalho compacto mobile-first */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-lg mx-auto lg:max-w-4xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {canReturnToPanel && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Painel</span>
              </button>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Gestor CEMAN · Relatório em Campo</span>
              </div>
              <div className="text-xs text-slate-500 truncate">
                {user?.email || 'Acesso direto sem login (validação do encarregado)'}
              </div>
            </div>
          </div>

          {user && (
            <button
              type="button"
              onClick={logout}
              className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 px-4 py-5 pb-28">
        <div className="max-w-lg mx-auto lg:max-w-4xl space-y-5">
          {/* Etapa 1: Validação direta do Encarregado por Matrícula ou CPF (sem login Google) */}
          {!validatedPerson ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Validação Exclusiva do Encarregado</span>
                </div>
                <h1 className="text-xl font-bold text-slate-900">
                  Identifique-se para abrir o Relatório
                </h1>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Acesso liberado diretamente pelo link (inclusive em guia anônima) mediante Matrícula do Servidor ou CPF do Terceirizado encarregado da missão.
                </p>
              </div>

              {campoError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {campoError}
                </div>
              )}

              {/* Seleção ou exibição da Missão */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Missão de Referência
                </label>
                {initialMissaoId && selectedMissao ? (
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">{selectedMissao.titulo}</div>
                    {selectedMissao.local && (
                      <div className="text-xs text-slate-600">Local: {selectedMissao.local}</div>
                    )}
                    {selectedMissao.encarregadoNome && (
                      <div className="text-xs font-medium text-emerald-800">
                        Encarregado designado: {selectedMissao.encarregadoNome}
                      </div>
                    )}
                  </div>
                ) : (
                  <select
                    value={missaoId}
                    onChange={(e) => handleMissaoChange(e.target.value)}
                    disabled={campoLoading}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">
                      {campoLoading ? 'Carregando missões...' : 'Selecione a missão...'}
                    </option>
                    {missoesDisponiveis.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.titulo} ({m.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <form onSubmit={handleValidarAcessoCampo} className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTipoPessoa('servidor');
                      setCodigoInput('');
                      setValidationError('');
                    }}
                    className={`min-h-[48px] px-3 py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                      tipoPessoa === 'servidor'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Servidor (Matrícula)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoPessoa('terceirizado');
                      setCodigoInput('');
                      setValidationError('');
                    }}
                    className={`min-h-[48px] px-3 py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                      tipoPessoa === 'terceirizado'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Terceirizado (CPF)
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {tipoPessoa === 'servidor' ? 'Matrícula Funcional *' : 'CPF *'}
                  </label>
                  <input
                    type="text"
                    required
                    inputMode={tipoPessoa === 'terceirizado' ? 'numeric' : 'text'}
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value)}
                    placeholder={
                      tipoPessoa === 'servidor' ? 'Ex.: 304112-0' : 'Ex.: 412.889.320-11'
                    }
                    className="w-full min-h-[48px] px-3.5 py-2.5 text-base font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {validationError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {validationError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={validating}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{validating ? 'Validando encarregado...' : 'Validar Acesso em Campo'}</span>
                </button>
              </form>

              {canReadAll && (state.servidores.length > 0 || state.terceirizados.length > 0) && (
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <div className="text-xs font-medium text-slate-500">
                    Acesso rápido (operador autenticado no painel):
                  </div>
                  <select
                    defaultValue=""
                    onChange={async (e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const [tipo, id] = val.split(':');
                      if (tipo === 'servidor') {
                        const srv = state.servidores.find((s) => s.id === id);
                        if (srv) {
                          const res = await onValidarPessoa('servidor', srv.matricula);
                          if (res && res.ativo) {
                            setValidatedPerson(res);
                            setEncarregadoInfo({
                              tipo: res.tipo,
                              pessoaId: res.pessoaId,
                              nomeExibicao: res.nomeExibicao,
                            });
                            if (selectedMissao) {
                              await hydrateDraftIfAvailable(
                                selectedMissao,
                                res.pessoaId,
                                user ? undefined : `campo_${res.pessoaId}`
                              );
                            }
                          }
                        }
                      } else {
                        const terc = state.terceirizados.find((t) => t.id === id);
                        if (terc) {
                          const res = await onValidarPessoa('terceirizado', terc.cpf);
                          if (res && res.ativo) {
                            setValidatedPerson(res);
                            setEncarregadoInfo({
                              tipo: res.tipo,
                              pessoaId: res.pessoaId,
                              nomeExibicao: res.nomeExibicao,
                            });
                            if (selectedMissao) {
                              await hydrateDraftIfAvailable(
                                selectedMissao,
                                res.pessoaId,
                                user ? undefined : `campo_${res.pessoaId}`
                              );
                            }
                          }
                        }
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50"
                  >
                    <option value="">Selecionar servidor ou terceirizado para testar...</option>
                    {state.servidores
                      .filter((s) => s.situacao === 'Ativo')
                      .map((s) => (
                        <option key={s.id} value={`servidor:${s.id}`}>
                          [Servidor] {s.nome} — Mat. {s.matricula}
                        </option>
                      ))}
                    {state.terceirizados.map((t) => (
                      <option key={t.id} value={`terceirizado:${t.id}`}>
                        [Terceirizado] {t.nome} — {t.funcao}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : savedProtocolId ? (
            /* Tela de Confirmação após envio */
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 text-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-slate-900">
                  Relatório de Missão Registrado
                </h1>
                <p className="text-sm text-slate-600">
                  Os dados de execução, frequência de egressos e conferência de material foram salvos.
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-left text-xs space-y-1.5">
                <div>
                  <span className="text-slate-500">Protocolo:</span>{' '}
                  <span className="font-mono font-semibold text-slate-900">{savedProtocolId}</span>
                </div>
                <div>
                  <span className="text-slate-500">Missão:</span>{' '}
                  <span className="font-semibold text-slate-900">{selectedMissao?.titulo}</span>
                </div>
                <div>
                  <span className="text-slate-500">Data / Hora:</span>{' '}
                  <span className="font-mono text-slate-900">
                    {formatDateBR(dataExecucao)} · {horaInicio}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Encarregado:</span>{' '}
                  <span className="text-slate-900">{encarregadoInfo?.nomeExibicao}</span>
                </div>
                <div>
                  <span className="text-slate-500">Registros:</span>{' '}
                  <span className="text-slate-900 font-mono">
                    {egressosList.length} egresso(s) · {materiaisList.length} material(is) · {fotosList.length} foto(s)
                  </span>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                <button
                  type="button"
                  onClick={handleResetAfterSuccess}
                  className="min-h-[48px] px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  Preencher Novo Relatório
                </button>
                {canReturnToPanel && onBackToApp && (
                  <button
                    type="button"
                    onClick={onBackToApp}
                    className="min-h-[48px] px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    Voltar ao Painel CEMAN
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Etapa 2: Formulário Mobile-First do Relatório de Missão */
            <form id="relatorio-campo-form" onSubmit={handleSubmit} className="space-y-4">
              {/* Crachá do profissional validado */}
              <div className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-emerald-700">
                    {validatedPerson.tipo === 'servidor'
                      ? 'Servidor Validado'
                      : 'Terceirizado Validado'}
                  </div>
                  <div className="text-base font-bold text-slate-900">
                    {validatedPerson.nomeExibicao}
                  </div>
                  <div className="text-xs font-mono text-slate-600">
                    {validatedPerson.identificacao}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={syncDraftToCloudNow}
                    disabled={syncState === 'syncing'}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Rascunho</span>
                  </button>
                  <button
                    type="button"
                    onClick={loadFieldCatalogs}
                    disabled={campoLoading}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${campoLoading ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Atualizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setValidatedPerson(null);
                      setCodigoInput('');
                    }}
                    className="min-h-[40px] px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                  >
                    Trocar
                  </button>
                </div>
              </div>

              {/* Barra discreta de rascunho contínuo / retomada */}
              {(draftResumedMsg || syncState !== 'idle') && (
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    {syncState === 'syncing' && (
                      <>
                        <Loader2 className="w-3.5 h-3.5 text-emerald-700 animate-spin shrink-0" />
                        <span>Salvando rascunho na nuvem...</span>
                      </>
                    )}
                    {syncState === 'synced' && (
                      <>
                        <Cloud className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>
                          {draftResumedMsg ||
                            `Salvamento contínuo ativo · Sincronizado às ${lastSyncTime || nowTimeHHMM()}`}
                        </span>
                      </>
                    )}
                    {syncState === 'local' && (
                      <>
                        <Cloud className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>
                          {draftResumedMsg || 'Salvo localmente · sincronizando com a nuvem...'}
                        </span>
                      </>
                    )}
                    {syncState === 'offline' && (
                      <>
                        <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="text-amber-800">
                          Sem conexão: rascunho mantido no aparelho e será enviado ao reconectar.
                        </span>
                      </>
                    )}
                    {syncState === 'idle' && draftResumedMsg && (
                      <span>{draftResumedMsg}</span>
                    )}
                  </div>
                  {(draftResumedMsg || syncState !== 'idle') && (
                    <button
                      type="button"
                      onClick={handleDescartarRascunho}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Descartar Rascunho</span>
                    </button>
                  )}
                </div>
              )}

              {campoError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {campoError}
                </div>
              )}

              {submitError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {submitError}
                </div>
              )}

              {/* 01. Dados da Missão e Encarregado */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  01. Missão, Horário e Encarregado
                </h2>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Missão *</label>
                  <select
                    required
                    value={missaoId}
                    onChange={(e) => handleMissaoChange(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">Selecione a missão...</option>
                    {missoesDisponiveis.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.titulo} ({m.status})
                      </option>
                    ))}
                  </select>
                  {selectedMissao?.equipeTrabalhoId && equipesMap[selectedMissao.equipeTrabalhoId] && (
                    <div className="mt-1.5 text-xs text-slate-600 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        Equipe designada:{' '}
                        <strong>{equipesMap[selectedMissao.equipeTrabalhoId].nome}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Local / Demanda *
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={localDemanda}
                      onChange={(e) => setLocalDemanda(e.target.value)}
                      onBlur={() => setLocalDemanda((v) => normalizeTitleCase(v))}
                      placeholder="Ex.: Sede MP CE — Pátio Interno"
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
                    <input
                      type="date"
                      required
                      value={dataExecucao}
                      onChange={(e) => setDataExecucao(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hora Início *
                    </label>
                    <input
                      type="time"
                      required
                      value={horaInicio}
                      onChange={(e) => setHoraInicio(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-slate-500">
                        Encarregado da Missão
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {encarregadoInfo?.nomeExibicao || 'Não definido'}
                      </div>
                    </div>
                    {!selectedMissao?.encarregadoId && (
                      <button
                        type="button"
                        onClick={() => setTrocandoEncarregado((v) => !v)}
                        className="min-h-[36px] px-2.5 text-xs font-medium text-emerald-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                      >
                        {trocandoEncarregado ? 'Cancelar' : 'Alterar'}
                      </button>
                    )}
                  </div>

                  {trocandoEncarregado && !selectedMissao?.encarregadoId && (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={encTipoLookup}
                          onChange={(e) =>
                            setEncTipoLookup(e.target.value as TipoPessoaOperacional)
                          }
                          className="min-h-[42px] px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="servidor">Servidor (Matrícula)</option>
                          <option value="terceirizado">Terceirizado (CPF)</option>
                        </select>
                        <input
                          type="text"
                          value={encCodigoLookup}
                          onChange={(e) => setEncCodigoLookup(e.target.value)}
                          placeholder={
                            encTipoLookup === 'servidor' ? 'Matrícula...' : 'CPF...'
                          }
                          className="min-h-[42px] px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                        />
                        <button
                          type="button"
                          onClick={handleLookupEncarregado}
                          className="min-h-[42px] px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                        >
                          Definir Encarregado
                        </button>
                      </div>
                      {encLookupError && (
                        <div className="text-xs text-rose-700">{encLookupError}</div>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Descrição do Serviço Executado *
                  </label>
                  <textarea
                    required
                    minLength={3}
                    rows={4}
                    value={descricaoServico}
                    onChange={(e) => setDescricaoServico(e.target.value)}
                    placeholder="Descreva as frentes atendidas, serviços realizados e observações..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </section>

              {/* 02. Componentes */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    02. Componentes ({componentes.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleAddComponenteSelf}
                    className="min-h-[38px] px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                  >
                    + Incluir-me na Equipe
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={compTipoLookup}
                    onChange={(e) =>
                      setCompTipoLookup(e.target.value as TipoPessoaOperacional)
                    }
                    className="min-h-[44px] px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="servidor">Servidor (Matrícula)</option>
                    <option value="terceirizado">Terceirizado (CPF)</option>
                  </select>
                  <input
                    type="text"
                    value={compCodigoLookup}
                    onChange={(e) => setCompCodigoLookup(e.target.value)}
                    placeholder={
                      compTipoLookup === 'servidor'
                        ? 'Matrícula do integrante'
                        : 'CPF do terceirizado'
                    }
                    className="min-h-[44px] px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleAddComponenteByLookup}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar</span>
                  </button>
                </div>

                {canReadAll && (state.servidores.length > 0 || state.terceirizados.length > 0) && (
                  <select
                    value={compQuickSelect}
                    onChange={(e) => handleAddComponenteFromSelect(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="">Ou selecionar integrante pela lista...</option>
                    {state.servidores.map((s) => (
                      <option key={s.id} value={s.id}>
                        [Servidor] {s.qra} — {s.nome}
                      </option>
                    ))}
                    {state.terceirizados.map((t) => (
                      <option key={t.id} value={t.id}>
                        [Terceirizado] {t.nome} ({t.funcao})
                      </option>
                    ))}
                  </select>
                )}

                {compLookupError && (
                  <div className="text-xs text-rose-700">{compLookupError}</div>
                )}

                {componentes.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum componente adicional informado além do encarregado.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {componentes.map((c, idx) => (
                      <div
                        key={`${c.tipo}_${c.pessoaId}`}
                        className="px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {c.nome}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {c.tipo === 'servidor' ? 'Servidor' : 'Terceirizado'} ·{' '}
                            {c.identificacao}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setComponentes((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-rose-700 rounded-lg"
                          aria-label="Remover componente"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 03. Frequência de Egressos por Equipe de Trabalho + Inclusão Extraordinária (Nome ou CPF) */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    03. Frequência de Egressos ({egressosList.filter((e) => e.presente).length}/
                    {egressosList.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Selecione a equipe de trabalho e utilize a inclusão extraordinária por Nome ou CPF caso necessário.
                  </p>
                </div>

                {/* Seletor por Equipe de Trabalho */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Equipe de Trabalho
                  </label>
                  <select
                    value={equipeSelecionadaId}
                    onChange={(e) => handleEquipeChange(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">Todas as Equipes de Trabalho</option>
                    {equipesLista.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Inclusão Extraordinária Manual filtrando por Nome ou CPF */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Inclusão Extraordinária Manual (Nome ou CPF)
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={extraordinarioBusca}
                      onChange={(e) => setExtraordinarioBusca(e.target.value)}
                      placeholder="Digite nome completo/parcial ou CPF (11 dígitos)..."
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  {extraordinarioBusca.trim() && (
                    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48 overflow-y-auto">
                      {extraordinarioResultados.length === 0 ? (
                        <div className="p-3 text-xs text-slate-500 text-center">
                          Nenhum egresso disponível encontrado para &ldquo;{extraordinarioBusca}&rdquo;.
                        </div>
                      ) : (
                        extraordinarioResultados.map((eg) => (
                          <div
                            key={eg.id}
                            className="px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 truncate">
                                {eg.nome}
                              </div>
                              <div className="text-xs text-slate-500 font-mono">
                                {eg.regime}
                                {eg.cpfMascarado ? ` · CPF ${eg.cpfMascarado}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleIncluirEgressoExtraordinario(eg)}
                              className="min-h-[38px] px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shrink-0"
                            >
                              + Incluir
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {egressosList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Nenhum egresso vinculado à equipe selecionada. Utilize a busca extraordinária acima para incluir.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {egressosList.map((eg, idx) => (
                      <div
                        key={eg.egressoId}
                        className="border border-slate-200 rounded-lg p-3.5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm text-slate-900">
                            {eg.egressoNome}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEgressosList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-700"
                            aria-label="Remover egresso"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setEgressosList((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, presente: !row.presente } : row
                                )
                              )
                            }
                            className={`min-h-[44px] px-4 inline-flex items-center gap-2 text-xs font-semibold rounded-lg border transition-colors ${
                              eg.presente
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-rose-50 text-rose-800 border-rose-300'
                            }`}
                          >
                            {eg.presente && <Check className="w-4 h-4" />}
                            <span>{eg.presente ? 'Presente' : 'Falta'}</span>
                          </button>

                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setEgressosList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, avaliacao: star } : row
                                    )
                                  )
                                }
                                className="min-w-[38px] min-h-[42px] flex items-center justify-center rounded-md hover:bg-slate-100"
                                aria-label={`Avaliar ${star} estrelas`}
                              >
                                <Star
                                  className={`w-5 h-5 ${
                                    star <= eg.avaliacao
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        <input
                          type="text"
                          value={eg.obs || ''}
                          onChange={(e) =>
                            setEgressosList((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, obs: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Observação opcional sobre desempenho..."
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 04. Conferência de Material (pré-carregada da missão + divergência justificada) */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      04. Conferência de Material ({materiaisList.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Confira os materiais previstos na missão; qualquer divergência de quantidade exige justificativa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPedidoModalOpen(true)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                  >
                    <PackagePlus className="w-4 h-4" />
                    <span>Pedir Material do Estoque</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <select
                    value={matToAdd}
                    onChange={(e) => setMatToAdd(e.target.value)}
                    className="flex-1 min-h-[44px] px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Incluir outro item do almoxarifado...</option>
                    {materiaisDisponiveis.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.tombo ? `[${m.tombo}] ` : ''}
                        {m.nomeAbreviado} ({getDisponiveis(m)} disp.)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={addMaterial}
                    className="min-h-[44px] px-3.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0"
                  >
                    Incluir
                  </button>
                </div>

                {materiaisList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Nenhum material listado para conferência até o momento.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {materiaisList.map((mat, idx) => {
                      const temDivergencia =
                        typeof mat.quantidadePrevista === 'number' &&
                        mat.quantidade !== mat.quantidadePrevista;
                      return (
                        <div
                          key={`${mat.materialId}_${idx}`}
                          className={`border rounded-lg p-3.5 space-y-3 ${
                            temDivergencia
                              ? 'border-amber-300 bg-amber-50/40'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-slate-900">
                                {mat.nomeAbreviado}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs font-mono text-slate-500">
                                {mat.tombo && <span>{mat.tombo}</span>}
                                {typeof mat.quantidadePrevista === 'number' && (
                                  <span className="text-emerald-800 font-semibold">
                                    Previsto: {mat.quantidadePrevista}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setMateriaisList((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-700"
                              aria-label="Remover material"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                              <button
                                type="button"
                                onClick={() =>
                                  setMateriaisList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, quantidade: Math.max(0, row.quantidade - 1) }
                                        : row
                                    )
                                  )
                                }
                                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                value={mat.quantidade}
                                onChange={(e) =>
                                  setMateriaisList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            quantidade: Math.max(0, Number(e.target.value) || 0),
                                          }
                                        : row
                                    )
                                  )
                                }
                                className="w-14 text-center text-sm font-mono font-semibold tabular-nums focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setMateriaisList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, quantidade: row.quantidade + 1 } : row
                                    )
                                  )
                                }
                                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>

                            <select
                              value={mat.condicao}
                              onChange={(e) =>
                                setMateriaisList((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, condicao: e.target.value as CondicaoMaterial }
                                      : row
                                  )
                                )
                              }
                              className="min-h-[40px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              {CONDICOES_MATERIAL.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>

                            <label className="min-h-[40px] inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer px-2 bg-white border border-slate-200 rounded-lg">
                              <input
                                type="checkbox"
                                checked={mat.conferido}
                                onChange={(e) =>
                                  setMateriaisList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, conferido: e.target.checked } : row
                                    )
                                  )
                                }
                                className="w-4 h-4 rounded border-slate-300 text-emerald-700"
                              />
                              <span>Conferido</span>
                            </label>
                          </div>

                          {temDivergencia && (
                            <div className="space-y-1.5 p-2.5 rounded-lg bg-amber-50 border border-amber-300">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Divergência (previsto {mat.quantidadePrevista}, conferido{' '}
                                  {mat.quantidade}) — Justificativa *
                                </span>
                              </div>
                              <input
                                type="text"
                                required
                                minLength={3}
                                value={mat.justificativaDivergencia || ''}
                                onChange={(e) =>
                                  setMateriaisList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? { ...row, justificativaDivergencia: e.target.value }
                                        : row
                                    )
                                  )
                                }
                                placeholder="Explique o motivo da diferença de quantidade..."
                                className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </div>
                          )}

                          <input
                            type="text"
                            value={mat.obs || ''}
                            onChange={(e) =>
                              setMateriaisList((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, obs: e.target.value } : row
                                )
                              )
                            }
                            placeholder="Observação sobre estado ou devolução..."
                            className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 05. Registro Fotográfico da Missão (com compressão automática) */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      05. Registro Fotográfico ({fotosList.length}/{FIELD_LIMITS.maxFotosRelatorio})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Imagens comprimidas automaticamente para constar no relatório. Fotos em alta resolução podem ser enviadas à parte ao gestor, se necessário.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      fotosList.length >= FIELD_LIMITS.maxFotosRelatorio || compressingPhoto
                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                    <span>{compressingPhoto ? 'Comprimindo foto...' : 'Tirar Foto (Câmera)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={fotosList.length >= FIELD_LIMITS.maxFotosRelatorio || compressingPhoto}
                      onChange={handleAddFotos}
                      className="sr-only"
                    />
                  </label>

                  <label
                    className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      fotosList.length >= FIELD_LIMITS.maxFotosRelatorio || compressingPhoto
                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>Escolher da Galeria</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={fotosList.length >= FIELD_LIMITS.maxFotosRelatorio || compressingPhoto}
                      onChange={handleAddFotos}
                      className="sr-only"
                    />
                  </label>
                </div>

                {photoError && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    {photoError}
                  </div>
                )}

                {fotosList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">
                    Nenhuma foto anexada até o momento (opcional).
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {fotosList.map((foto, idx) => (
                      <div
                        key={foto.id}
                        className="border border-slate-200 rounded-lg p-3 space-y-2.5 bg-slate-50/50"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-slate-200 border border-slate-200">
                          <img
                            src={foto.imagemData}
                            alt={foto.legenda || `Foto ${idx + 1} da missão`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFotosList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remover foto"
                            className="absolute top-2 right-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white/90 text-rose-700 hover:bg-white border border-slate-200 shadow-sm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={foto.momento || 'Geral'}
                            onChange={(e) =>
                              setFotosList((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, momento: e.target.value as MomentoFotoMissao }
                                    : row
                                )
                              )
                            }
                            className="min-h-[38px] px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white font-medium"
                          >
                            {MOMENTOS_FOTO.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs font-mono text-slate-500">
                            {foto.registradoEm || '—'}
                          </span>
                        </div>

                        <input
                          type="text"
                          maxLength={200}
                          value={foto.legenda || ''}
                          onChange={(e) =>
                            setFotosList((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, legenda: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Legenda opcional (ex.: Frente limpa pós-capina)..."
                          className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </form>
          )}
        </div>
      </main>

      {/* Barra inferior fixa (compacta para mobile) */}
      {validatedPerson && !savedProtocolId && (
        <div className="fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-3 z-30">
          <div className="max-w-lg mx-auto lg:max-w-4xl flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums hidden sm:block">
              {componentes.length} comp. · {egressosList.filter((e) => e.presente).length} egressos ·{' '}
              {materiaisList.length} mat. · {fotosList.length} foto(s)
            </div>
            <button
              type="submit"
              form="relatorio-campo-form"
              disabled={saving}
              className="w-full sm:w-auto sm:ml-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Enviando Relatório...' : 'Finalizar e Enviar Relatório'}</span>
            </button>
          </div>
        </div>
      )}

      <PedidoMaterialModal
        open={pedidoModalOpen}
        onClose={() => setPedidoModalOpen(false)}
        materiaisOverride={materiaisDisponiveis}
        responsavelPadrao={validatedPerson?.nomeExibicao}
        missaoId={selectedMissao?.id}
        missaoTitulo={selectedMissao?.titulo}
        onConfirmPedido={async (params) => {
          await onMovimentarEstoque({
            ...params,
            campoActorId:
              user || !validatedPerson ? undefined : `campo_${validatedPerson.pessoaId}`,
          });
          await loadFieldCatalogs();
        }}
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
              obs: 'Solicitado em campo via Relatório de Missão',
            },
          ]);
        }}
      />
    </div>
  );
}
