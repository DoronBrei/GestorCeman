import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import {
  buildInscricaoAbonoLink,
  clampString,
  formatDataTurnoCompleta,
  formatDateBR,
  formatShortTeamName,
  normalizeTitleCase,
  resolveEquipeDoDia,
  todayIso,
} from '../lib/utils';
import {
  InscricaoAbono,
  Intersticio,
  STATUS_INSCRICAO,
  Servidor,
  StatusInscricao,
  VagaAbono,
} from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface AbonosViewProps {
  state: CemanState;
  selectedIntersticioId?: string;
  onSelectIntersticioId?: (id: string) => void;
  onIrParaIntersticios?: () => void;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
  onCreateVagasLote: (
    vagas: Array<{
      intersticioId: string;
      atividade: string;
      dataTurno: string;
      equipeDiaId?: string;
      equipeDiaNome?: string;
      horaInicio?: string;
      horasPorVaga: number;
      quantidadeVagas: number;
      obs?: string;
    }>
  ) => Promise<void>;
  onSaveInscricao: (params: {
    id: string | null;
    intersticio: Intersticio;
    vagaId?: string;
    servidor: Servidor;
    dataTurno: string;
    equipeDiaNome?: string;
    horasSolicitadas: number;
    disponibilidadeHoras?: number;
    atividadeMissao: string;
    local?: string;
    status: StatusInscricao;
    obs: string;
  }) => Promise<void>;
  onAbrirInscricaoPublica: (intersticioId?: string) => void;
  onDistribuirVagas: (params: {
    intersticio: Intersticio;
    preencherVagasOciosas: boolean;
  }) => Promise<{
    confirmadasDeInscritos: number;
    alocacoesAutomaticas: number;
    vagasRestantes: number;
    avisos: string[];
  }>;
}

const WEEKDAY_LABELS: { day: number; label: string }[] = [
  { day: 0, label: 'Dom' },
  { day: 1, label: 'Seg' },
  { day: 2, label: 'Ter' },
  { day: 3, label: 'Qua' },
  { day: 4, label: 'Qui' },
  { day: 5, label: 'Sex' },
  { day: 6, label: 'Sáb' },
];

export function AbonosView({
  state,
  selectedIntersticioId,
  onSelectIntersticioId,
  onIrParaIntersticios,
  onSave,
  onDelete,
  onCreateVagasLote,
  onSaveInscricao,
  onAbrirInscricaoPublica,
  onDistribuirVagas,
}: AbonosViewProps) {
  const [localIntId, setLocalIntId] = useState<string>(selectedIntersticioId || '');
  const [vagasExpanded, setVagasExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (selectedIntersticioId) {
      setLocalIntId(selectedIntersticioId);
    }
  }, [selectedIntersticioId]);

  const effectiveIntId = selectedIntersticioId || localIntId;
  const setSelectedIntId = (id: string) => {
    setLocalIntId(id);
    onSelectIntersticioId?.(id);
  };

  // Banner de link público copiado
  const [linkBanner, setLinkBanner] = useState<{
    intersticioId: string;
    intersticioNome: string;
    url: string;
    copied: boolean;
  } | null>(null);

  // Modal Criar / Editar Vaga de Abono (Atividade + Data + Equipe do Dia + Hora Início + Horas/Vaga + Qtd)
  const [vagaModalOpen, setVagaModalOpen] = useState(false);
  const [editingVaga, setEditingVaga] = useState<VagaAbono | null>(null);
  const [vagaModoLote, setVagaModoLote] = useState(false);
  const [vagaAtividade, setVagaAtividade] = useState('');
  const [vagaDataTurno, setVagaDataTurno] = useState(todayIso());
  const [vagaEquipeDiaId, setVagaEquipeDiaId] = useState('');
  const [loteDataInicio, setLoteDataInicio] = useState(todayIso());
  const [loteDataFim, setLoteDataFim] = useState(todayIso());
  const [loteDiasSemana, setLoteDiasSemana] = useState<number[]>([1, 2, 3, 4, 5]);
  const [vagaHoraInicio, setVagaHoraInicio] = useState('07:00');
  const [vagaHorasPorVaga, setVagaHorasPorVaga] = useState('10');
  const [vagaQtd, setVagaQtd] = useState('1');
  const [vagaObs, setVagaObs] = useState('');
  const [vagaSaving, setVagaSaving] = useState(false);
  const [vagaError, setVagaError] = useState('');

  // Modal Escala de Equipes do Plantão no Interstício
  const [escalaModalOpen, setEscalaModalOpen] = useState(false);
  const [escalaDataBase, setEscalaDataBase] = useState(todayIso());
  const [escalaEquipesSeq, setEscalaEquipesSeq] = useState<Array<{ id: string; nome: string }>>([]);
  const [escalaSaving, setEscalaSaving] = useState(false);
  const [escalaError, setEscalaError] = useState('');

  // Modal Edição Administrativa de Inscrição Existente
  const [inscModalOpen, setInscModalOpen] = useState(false);
  const [editingInsc, setEditingInsc] = useState<InscricaoAbono | null>(null);
  const [vagaIdSelecionada, setVagaIdSelecionada] = useState('');
  const [servidorId, setServidorId] = useState('');
  const [dataTurno, setDataTurno] = useState(todayIso());
  const [horasSolicitadas, setHorasSolicitadas] = useState('10');
  const [dispHorasInsc, setDispHorasInsc] = useState('');
  const [atividadeMissao, setAtividadeMissao] = useState('');
  const [statusInsc, setStatusInsc] = useState<StatusInscricao>('Inscrito');
  const [obsInsc, setObsInsc] = useState('');
  const [inscSaving, setInscSaving] = useState(false);
  const [inscError, setInscError] = useState('');

  // Modal Distribuição Automática de Vagas
  const [distModalOpen, setDistModalOpen] = useState(false);
  const [distTargetInt, setDistTargetInt] = useState<Intersticio | null>(null);
  const [preencherOciosas, setPreencherOciosas] = useState(true);
  const [distRunning, setDistRunning] = useState(false);
  const [distError, setDistError] = useState('');
  const [distResultBanner, setDistResultBanner] = useState<{
    intersticioNome: string;
    confirmadasDeInscritos: number;
    alocacoesAutomaticas: number;
    vagasRestantes: number;
    avisos: string[];
  } | null>(null);

  const activeIntersticio = useMemo(() => {
    if (effectiveIntId) {
      return state.intersticios.find((i) => i.id === effectiveIntId) || state.intersticios[0] || null;
    }
    return state.intersticios[0] || null;
  }, [state.intersticios, effectiveIntId]);

  const vagasDoIntersticio = useMemo(() => {
    if (!activeIntersticio) return [];
    return state.vagasAbono.filter((v) => v.intersticioId === activeIntersticio.id);
  }, [state.vagasAbono, activeIntersticio]);

  const inscricoesDoIntersticio = useMemo(() => {
    if (!activeIntersticio) return [];
    return state.inscricoes.filter((i) => i.intersticioId === activeIntersticio.id);
  }, [state.inscricoes, activeIntersticio]);

  const ocupacaoPorVaga = useMemo(() => {
    const map = new Map<string, number>();
    for (const insc of inscricoesDoIntersticio) {
      if (insc.vagaId && insc.status !== 'Cancelado' && insc.status !== 'Reserva') {
        map.set(insc.vagaId, (map.get(insc.vagaId) || 0) + 1);
      }
    }
    return map;
  }, [inscricoesDoIntersticio]);

  const totalVagasDefinidas = useMemo(
    () => vagasDoIntersticio.reduce((acc, v) => acc + v.quantidadeVagas, 0),
    [vagasDoIntersticio]
  );

  const horasAlocadasEmVagas = useMemo(
    () => vagasDoIntersticio.reduce((acc, v) => acc + v.horasPorVaga * v.quantidadeVagas, 0),
    [vagasDoIntersticio]
  );

  const saldoHorasIntersticio = useMemo(() => {
    if (!activeIntersticio) return 0;
    const usadas = Math.max(activeIntersticio.horasUsadas || 0, horasAlocadasEmVagas);
    return Math.max(0, activeIntersticio.horasDisponibilizadas - usadas);
  }, [activeIntersticio, horasAlocadasEmVagas]);

  const ocupacaoVagas = useMemo(() => {
    const confirmadas = inscricoesDoIntersticio.filter((i) => i.status === 'Confirmado').length;
    const inscritas = inscricoesDoIntersticio.filter((i) => i.status === 'Inscrito').length;
    const reserva = inscricoesDoIntersticio.filter((i) => i.status === 'Reserva').length;
    return { confirmadas, inscritas, reserva };
  }, [inscricoesDoIntersticio]);

  const selectedServidorObj = useMemo(
    () => state.servidores.find((s) => s.id === servidorId) || null,
    [state.servidores, servidorId]
  );

  const loteDatasGeradas = useMemo(() => {
    if (!vagaModoLote || !loteDataInicio || !loteDataFim || loteDataFim < loteDataInicio) {
      return [];
    }
    const [sy, sm, sd] = loteDataInicio.split('-').map(Number);
    const [ey, em, ed] = loteDataFim.split('-').map(Number);
    if (!sy || !sm || !sd || !ey || !em || !ed) return [];

    const result: string[] = [];
    const cursor = new Date(sy, sm - 1, sd);
    const endDate = new Date(ey, em - 1, ed);
    let guard = 0;
    while (cursor <= endDate && guard < 120) {
      guard += 1;
      if (loteDiasSemana.includes(cursor.getDay())) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        result.push(`${y}-${m}-${d}`);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }, [vagaModoLote, loteDataInicio, loteDataFim, loteDiasSemana]);

  useEffect(() => {
    if (linkBanner?.copied) {
      const t = setTimeout(() => {
        setLinkBanner((prev) => (prev ? { ...prev, copied: false } : null));
      }, 3000);
      return () => clearTimeout(t);
    }
  }, [linkBanner?.copied]);

  const vagasAccessors = useMemo(
    () => ({
      atividade: (v: VagaAbono) => v.atividade,
      dataTurno: (v: VagaAbono) => v.dataTurno,
      horasPorVaga: (v: VagaAbono) => v.horasPorVaga,
      ocupacao: (v: VagaAbono) => ocupacaoPorVaga.get(v.id) || 0,
    }),
    [ocupacaoPorVaga]
  );

  const {
    sortedItems: sortedVagas,
    sortConfig: vagasSort,
    requestSort: requestVagasSort,
  } = useTableSort(vagasDoIntersticio, vagasAccessors, { key: 'dataTurno', direction: 'asc' });

  const inscAccessors = useMemo(
    () => ({
      servidorNome: (i: InscricaoAbono) => i.servidorNome,
      atividadeMissao: (i: InscricaoAbono) => i.atividadeMissao || '',
      dataTurno: (i: InscricaoAbono) => i.dataTurno,
      horasSolicitadas: (i: InscricaoAbono) => i.horasSolicitadas,
      status: (i: InscricaoAbono) => i.status,
    }),
    []
  );

  const {
    sortedItems: sortedInscricoes,
    sortConfig: inscSort,
    requestSort: requestInscSort,
  } = useTableSort(inscricoesDoIntersticio, inscAccessors, { key: 'dataTurno', direction: 'asc' });

  const distPreviewStats = useMemo(() => {
    if (!distTargetInt) return null;
    const vagasTarget = state.vagasAbono.filter((v) => v.intersticioId === distTargetInt.id);
    const inscTarget = state.inscricoes.filter((i) => i.intersticioId === distTargetInt.id);
    const totalPostos = vagasTarget.reduce((acc, v) => acc + v.quantidadeVagas, 0);
    const confirmados = inscTarget.filter((i) => i.status === 'Confirmado').length;
    const pendentes = inscTarget.filter(
      (i) => i.status === 'Inscrito' || i.status === 'Reserva'
    ).length;
    const postosAbertos = vagasTarget.reduce((acc, v) => {
      const confVaga = inscTarget.filter(
        (i) => i.vagaId === v.id && i.status === 'Confirmado'
      ).length;
      return acc + Math.max(0, v.quantidadeVagas - confVaga);
    }, 0);
    const servidoresAtivos = state.servidores.filter((s) => s.situacao === 'Ativo').length;
    return {
      qtdTurnosVaga: vagasTarget.length,
      totalPostos,
      confirmados,
      pendentes,
      postosAbertos,
      servidoresAtivos,
    };
  }, [distTargetInt, state.vagasAbono, state.inscricoes, state.servidores]);

  const openNewVaga = (startInBatch = false) => {
    if (!activeIntersticio) return;
    setEditingVaga(null);
    setVagaModoLote(startInBatch);
    setVagaAtividade('');
    const baseInicio = activeIntersticio.dataInicio || todayIso();
    const baseFim = activeIntersticio.dataFim || baseInicio;
    setVagaDataTurno(baseInicio);
    setVagaEquipeDiaId('');
    setLoteDataInicio(baseInicio);
    setLoteDataFim(baseFim >= baseInicio ? baseFim : baseInicio);
    setLoteDiasSemana([1, 2, 3, 4, 5]);
    setVagaHoraInicio('07:00');
    setVagaHorasPorVaga('10');
    setVagaQtd('1');
    setVagaObs('');
    setVagaError('');
    setVagaModalOpen(true);
  };

  const openEditVaga = (v: VagaAbono) => {
    setEditingVaga(v);
    setVagaModoLote(false);
    setVagaAtividade(v.atividade);
    setVagaDataTurno(v.dataTurno);
    setVagaEquipeDiaId(v.equipeDiaId || '');
    setVagaHoraInicio(v.horaInicio || '07:00');
    setVagaHorasPorVaga(String(v.horasPorVaga));
    setVagaQtd(String(v.quantidadeVagas));
    setVagaObs(v.obs || '');
    setVagaError('');
    setVagaModalOpen(true);
  };

  const openEscalaModal = () => {
    if (!activeIntersticio) return;
    setEscalaDataBase(activeIntersticio.escalaDataBase || activeIntersticio.dataInicio || todayIso());
    if (activeIntersticio.escalaEquipes && activeIntersticio.escalaEquipes.length > 0) {
      setEscalaEquipesSeq(activeIntersticio.escalaEquipes);
    } else {
      setEscalaEquipesSeq(
        state.equipes.map((eq) => ({
          id: eq.id,
          nome: formatShortTeamName(eq.nome),
        }))
      );
    }
    setEscalaError('');
    setEscalaModalOpen(true);
  };

  const toggleEscalaEquipe = (eq: { id: string; nome: string }) => {
    setEscalaEquipesSeq((prev) => {
      const exists = prev.some((item) => item.id === eq.id);
      if (exists) {
        return prev.filter((item) => item.id !== eq.id);
      }
      return [...prev, { id: eq.id, nome: formatShortTeamName(eq.nome) }];
    });
  };

  const moveEscalaEquipe = (index: number, delta: -1 | 1) => {
    setEscalaEquipesSeq((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSaveEscala = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIntersticio) return;
    if (!escalaDataBase) {
      setEscalaError('Informe a data base da escala.');
      return;
    }
    setEscalaSaving(true);
    setEscalaError('');
    try {
      await onSave('intersticios', activeIntersticio.id, {
        escalaDataBase,
        escalaEquipes: escalaEquipesSeq.map((item) => ({
          id: item.id,
          nome: formatShortTeamName(item.nome),
        })),
      });
      setEscalaModalOpen(false);
    } catch (err) {
      setEscalaError(err instanceof Error ? err.message : 'Erro ao salvar escala de equipes.');
    } finally {
      setEscalaSaving(false);
    }
  };

  const toggleLoteDiaSemana = (day: number) => {
    setLoteDiasSemana((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
  };

  const consumoPrevistoVaga = useMemo(() => {
    const h = Math.max(1, Number(vagaHorasPorVaga) || 10);
    const q = Math.max(1, Math.floor(Number(vagaQtd) || 1));
    const multiplicador = !editingVaga && vagaModoLote ? loteDatasGeradas.length : 1;
    const totalNovo = h * q * multiplicador;
    const horasAntigasEdit = editingVaga
      ? editingVaga.horasPorVaga * editingVaga.quantidadeVagas
      : 0;
    const consumoLiquido = totalNovo - horasAntigasEdit;
    const restanteApos = saldoHorasIntersticio - consumoLiquido;
    return { totalNovo, consumoLiquido, restanteApos };
  }, [
    vagaHorasPorVaga,
    vagaQtd,
    editingVaga,
    vagaModoLote,
    loteDatasGeradas.length,
    saldoHorasIntersticio,
  ]);

  const handleSaveVaga = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIntersticio) return;
    const atividadeNorm = clampString(normalizeTitleCase(vagaAtividade), 140);
    if (atividadeNorm.length < 2) {
      setVagaError('Informe a Atividade (ex.: Capina / Limpeza).');
      return;
    }

    const horasVaga = Math.max(1, Math.min(48, Number(vagaHorasPorVaga) || 10));
    const qtdVagas = Math.max(1, Math.min(500, Math.floor(Number(vagaQtd) || 1)));
    const equipeSelecionada = vagaEquipeDiaId
      ? state.equipes.find((eq) => eq.id === vagaEquipeDiaId)
      : undefined;

    setVagaSaving(true);
    setVagaError('');
    try {
      if (!editingVaga && vagaModoLote) {
        if (loteDatasGeradas.length === 0) {
          setVagaError('Selecione um intervalo e ao menos um dia da semana válido para o lote.');
          setVagaSaving(false);
          return;
        }
        await onCreateVagasLote(
          loteDatasGeradas.map((dt) => {
            const eqRes = equipeSelecionada
              ? {
                  equipeId: equipeSelecionada.id,
                  equipeNome: formatShortTeamName(equipeSelecionada.nome),
                }
              : resolveEquipeDoDia({
                  dataTurno: dt,
                  escalaDataBase: activeIntersticio.escalaDataBase,
                  escalaEquipes: activeIntersticio.escalaEquipes,
                });
            return {
              intersticioId: activeIntersticio.id,
              atividade: atividadeNorm,
              dataTurno: dt,
              equipeDiaId: eqRes.equipeId || '',
              equipeDiaNome: eqRes.equipeNome || '',
              horaInicio: clampString(vagaHoraInicio, 10),
              horasPorVaga: horasVaga,
              quantidadeVagas: qtdVagas,
              obs: clampString(vagaObs, 400),
            };
          })
        );
        setVagaModalOpen(false);
        return;
      }

      const eqUnica = equipeSelecionada
        ? {
            equipeId: equipeSelecionada.id,
            equipeNome: formatShortTeamName(equipeSelecionada.nome),
          }
        : { equipeId: '', equipeNome: '' };

      const payload: Record<string, unknown> = {
        intersticioId: editingVaga ? editingVaga.intersticioId : activeIntersticio.id,
        missaoId: '',
        atividade: atividadeNorm,
        local: '',
        dataTurno: vagaDataTurno,
        equipeDiaId: eqUnica.equipeId,
        equipeDiaNome: eqUnica.equipeNome,
        horaInicio: clampString(vagaHoraInicio, 10),
        horaFim: '',
        horasPorVaga: horasVaga,
        quantidadeVagas: qtdVagas,
        obs: clampString(vagaObs, 400),
      };
      await onSave('vagasAbono', editingVaga?.id || null, payload);
      setVagaModalOpen(false);
    } catch (err) {
      setVagaError(err instanceof Error ? err.message : 'Erro ao salvar vaga de abono.');
    } finally {
      setVagaSaving(false);
    }
  };

  const handleCopiarLinkInscricao = async (item: Intersticio) => {
    const url = buildInscricaoAbonoLink(item.id);
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    setLinkBanner({
      intersticioId: item.id,
      intersticioNome: item.nome,
      url,
      copied,
    });
  };

  const openDistribuicaoModal = (item: Intersticio) => {
    setSelectedIntId(item.id);
    setDistTargetInt(item);
    setDistError('');
    setPreencherOciosas(true);
    setDistModalOpen(true);
  };

  const handleExecutarDistribuicao = async () => {
    if (!distTargetInt) return;
    setDistRunning(true);
    setDistError('');
    try {
      const res = await onDistribuirVagas({
        intersticio: distTargetInt,
        preencherVagasOciosas: preencherOciosas,
      });
      setDistModalOpen(false);
      setDistResultBanner({
        intersticioNome: distTargetInt.nome,
        ...res,
      });
    } catch (err) {
      setDistError(err instanceof Error ? err.message : 'Erro ao distribuir vagas automaticamente.');
    } finally {
      setDistRunning(false);
    }
  };

  const openEditInscricao = (insc: InscricaoAbono) => {
    setEditingInsc(insc);
    setVagaIdSelecionada(insc.vagaId || '');
    setServidorId(insc.servidorId);
    setDataTurno(insc.dataTurno);
    setHorasSolicitadas(String(insc.horasSolicitadas));
    setDispHorasInsc(insc.disponibilidadeHoras ? String(insc.disponibilidadeHoras) : '');
    setAtividadeMissao(insc.atividadeMissao || '');
    setStatusInsc(insc.status);
    setObsInsc(insc.obs || '');
    setInscError('');
    setInscModalOpen(true);
  };

  const handleSelectVagaInEditModal = (vagaId: string) => {
    setVagaIdSelecionada(vagaId);
    const vaga = vagasDoIntersticio.find((v) => v.id === vagaId);
    if (vaga) {
      setAtividadeMissao(vaga.atividade);
      setDataTurno(vaga.dataTurno);
      setHorasSolicitadas(String(vaga.horasPorVaga));
    }
  };

  const handleSaveEditInscricao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIntersticio || !selectedServidorObj || !editingInsc) {
      setInscError('Selecione um servidor e uma inscrição válidos.');
      return;
    }

    const hrs = Math.max(1, Math.min(48, Number(horasSolicitadas) || 0));
    const disp = dispHorasInsc.trim() ? Math.max(0, Math.min(1000, Number(dispHorasInsc) || 0)) : undefined;
    const vagaSel = vagasDoIntersticio.find((v) => v.id === vagaIdSelecionada);
    const eqRes = resolveEquipeDoDia({
      dataTurno,
      vagaEquipeId: vagaSel?.equipeDiaId,
      vagaEquipeNome: vagaSel?.equipeDiaNome || editingInsc.equipeDiaNome,
      escalaDataBase: activeIntersticio.escalaDataBase,
      escalaEquipes: activeIntersticio.escalaEquipes,
    });
    setInscSaving(true);
    setInscError('');
    try {
      await onSaveInscricao({
        id: editingInsc.id,
        intersticio: activeIntersticio,
        vagaId: vagaIdSelecionada || undefined,
        servidor: selectedServidorObj,
        dataTurno,
        equipeDiaNome: eqRes.equipeNome || '',
        horasSolicitadas: hrs,
        disponibilidadeHoras: disp,
        atividadeMissao: normalizeTitleCase(atividadeMissao),
        local: '',
        status: statusInsc,
        obs: obsInsc,
      });
      setInscModalOpen(false);
      setEditingInsc(null);
    } catch (err) {
      setInscError(err instanceof Error ? err.message : 'Erro ao atualizar inscrição.');
    } finally {
      setInscSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Controle de Abonos"
        subtitle="Oferta de vagas por atividade em lote ou avulsa, escala de equipes do dia, link público de inscrição e distribuição automática."
        action={
          activeIntersticio ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeIntersticio.id}
                onChange={(e) => setSelectedIntId(e.target.value)}
                aria-label="Selecionar interstício"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[260px]"
              >
                {state.intersticios.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome} ({item.status})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openEscalaModal}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4 text-emerald-700" />
                <span>Escala de Equipes</span>
              </button>
              <button
                type="button"
                onClick={() => openNewVaga(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Criar Vagas em Lote</span>
              </button>
              <button
                type="button"
                onClick={() => openNewVaga(false)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Vaga de Abono</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {linkBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
              {linkBanner.copied ? (
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span>
                {linkBanner.copied
                  ? `Link de inscrição copiado (${linkBanner.intersticioNome})`
                  : `Link público de inscrição (${linkBanner.intersticioNome})`}
              </span>
            </div>
            <div className="text-xs font-mono text-emerald-800 bg-white border border-emerald-200 rounded-md px-2.5 py-1.5 break-all">
              {linkBanner.url}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAbrirInscricaoPublica(linkBanner.intersticioId)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Link de Inscrição</span>
            </button>
            <button
              type="button"
              onClick={() => setLinkBanner(null)}
              className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {distResultBanner && (
        <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs">
            <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>Distribuição Automática Concluída — {distResultBanner.intersticioNome}</span>
            </div>
            <p className="text-slate-200">
              <strong>{distResultBanner.confirmadasDeInscritos}</strong> inscrição(ões) confirmada(s)
              · <strong>{distResultBanner.alocacoesAutomaticas}</strong> alocação(ões) automática(s)
              de vagas ociosas · <strong>{distResultBanner.vagasRestantes}</strong> posto(s) ainda
              em aberto.
            </p>
            {distResultBanner.avisos.length > 0 && (
              <p className="text-amber-300">Observações: {distResultBanner.avisos.join(' | ')}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDistResultBanner(null)}
            className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg self-start sm:self-center whitespace-nowrap"
          >
            Dispensar
          </button>
        </div>
      )}

      {!activeIntersticio ? (
        <EmptyState
          title="Nenhum interstício cadastrado"
          description="Cadastre ao menos um interstício em Cronograma > Interstícios para criar vagas de abono e distribuir inscritos."
          actionLabel={onIrParaIntersticios ? 'Ir para Interstícios' : undefined}
          onAction={onIrParaIntersticios}
        />
      ) : (
        <div className="space-y-6">
          {/* Resumo Numérico do Interstício Selecionado */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Horas Disponibilizadas</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {activeIntersticio.horasDisponibilizadas}h
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Horas Alocadas / Saldo</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {Math.max(activeIntersticio.horasUsadas || 0, horasAlocadasEmVagas)}h{' '}
                <span className="text-sm font-normal text-slate-500">
                  (Saldo: {saldoHorasIntersticio}h)
                </span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Vagas Criadas</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {totalVagasDefinidas}{' '}
                <span className="text-sm font-normal text-slate-500">
                  ({vagasDoIntersticio.length} turno{vagasDoIntersticio.length === 1 ? '' : 's'})
                </span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Inscrições</div>
              <div className="text-xs text-slate-700 font-mono tabular-nums mt-2">
                {ocupacaoVagas.confirmadas} conf. · {ocupacaoVagas.inscritas} inscr. ·{' '}
                {ocupacaoVagas.reserva} res.
              </div>
            </div>
          </div>

          {/* 1. Vagas de Abono Disponíveis (Retraída por padrão; expande ao clicar) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setVagasExpanded((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setVagasExpanded((prev) => !prev);
                }
              }}
              aria-expanded={vagasExpanded}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer hover:bg-slate-50/80 transition-colors select-none"
            >
              <div className="flex items-start gap-2.5">
                {vagasExpanded ? (
                  <ChevronDown className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                )}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Vagas de Abono Disponíveis — {activeIntersticio.nome} ({vagasDoIntersticio.length} turno
                    {vagasDoIntersticio.length === 1 ? '' : 's'} · {totalVagasDefinidas} vaga
                    {totalVagasDefinidas === 1 ? '' : 's'})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {vagasExpanded
                      ? 'Clique no cabeçalho para retrair a lista de vagas.'
                      : 'Seção retraída para melhor visualização. Clique aqui para expandir e gerenciar as vagas.'}
                  </p>
                </div>
              </div>
              <div
                className="flex flex-wrap gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => openNewVaga(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>Criar em Lote</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewVaga(false)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Vaga de Abono</span>
                </button>
              </div>
            </div>

            {vagasExpanded && (
              <div className="border-t border-slate-200">
                {vagasDoIntersticio.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nenhuma vaga de abono criada neste interstício. Clique em &ldquo;Nova Vaga de
                    Abono&rdquo; ou &ldquo;Criar em Lote&rdquo; para ofertar vagas.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <SortableTh
                            label="Atividade"
                            sortKey="atividade"
                            sortConfig={vagasSort}
                            onSort={requestVagasSort}
                          />
                          <SortableTh
                            label="Data / Hora Início"
                            sortKey="dataTurno"
                            sortConfig={vagasSort}
                            onSort={requestVagasSort}
                          />
                          <SortableTh
                            label="Horas / Vaga"
                            sortKey="horasPorVaga"
                            sortConfig={vagasSort}
                            onSort={requestVagasSort}
                            align="right"
                          />
                          <SortableTh
                            label="Ocupação"
                            sortKey="ocupacao"
                            sortConfig={vagasSort}
                            onSort={requestVagasSort}
                            align="right"
                          />
                          <th className="px-4 py-3 font-medium text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sortedVagas.map((v) => {
                          const ocupadas = ocupacaoPorVaga.get(v.id) || 0;
                          const disponiveis = Math.max(0, v.quantidadeVagas - ocupadas);
                          const equipeDia = resolveEquipeDoDia({
                            dataTurno: v.dataTurno,
                            vagaEquipeId: v.equipeDiaId,
                            vagaEquipeNome: v.equipeDiaNome,
                            escalaDataBase: activeIntersticio.escalaDataBase,
                            escalaEquipes: activeIntersticio.escalaEquipes,
                          }).equipeNome;
                          return (
                            <tr key={v.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="font-medium text-slate-900">{v.atividade}</div>
                                {v.obs && <div className="text-xs text-slate-500">{v.obs}</div>}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                <div>{formatDataTurnoCompleta(v.dataTurno, equipeDia)}</div>
                                {v.horaInicio && (
                                  <div className="text-slate-400">Início às {v.horaInicio}</div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                                {v.horasPorVaga}h
                                <div className="text-xs text-slate-400 font-normal">
                                  Total: {v.horasPorVaga * v.quantidadeVagas}h
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <span className="font-semibold text-slate-900">
                                  {ocupadas} / {v.quantidadeVagas}
                                </span>
                                <div
                                  className={`text-xs ${
                                    disponiveis > 0 ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {disponiveis > 0
                                    ? `${disponiveis} disponível(is)`
                                    : 'Lotada (Reserva)'}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEditVaga(v)}
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                                  title="Editar Vaga"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDelete('vagasAbono', v.id)}
                                  className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md ml-1"
                                  title="Excluir Vaga"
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
                )}
              </div>
            )}
          </div>

          {/* 2. Tabela de Servidores Inscritos no Interstício */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Servidores Inscritos ({inscricoesDoIntersticio.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Inscrições realizadas via link público ou distribuídas automaticamente neste interstício.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopiarLinkInscricao(activeIntersticio)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copiar Link de Inscrição</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDistribuicaoModal(activeIntersticio)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Distribuir Vagas</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Servidor / QRA"
                      sortKey="servidorNome"
                      sortConfig={inscSort}
                      onSort={requestInscSort}
                    />
                    <SortableTh
                      label="Atividade"
                      sortKey="atividadeMissao"
                      sortConfig={inscSort}
                      onSort={requestInscSort}
                    />
                    <SortableTh
                      label="Data Turno"
                      sortKey="dataTurno"
                      sortConfig={inscSort}
                      onSort={requestInscSort}
                    />
                    <SortableTh
                      label="Horas"
                      sortKey="horasSolicitadas"
                      sortConfig={inscSort}
                      onSort={requestInscSort}
                      align="right"
                    />
                    <SortableTh
                      label="Status"
                      sortKey="status"
                      sortConfig={inscSort}
                      onSort={requestInscSort}
                    />
                    <th className="px-4 py-3 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedInscricoes.map((insc) => {
                    const tone =
                      insc.status === 'Confirmado'
                        ? 'success'
                        : insc.status === 'Inscrito' || insc.status === 'Reserva'
                        ? 'warning'
                        : 'danger';
                    const vagaRel = insc.vagaId
                      ? vagasDoIntersticio.find((v) => v.id === insc.vagaId)
                      : undefined;
                    const eqDia = resolveEquipeDoDia({
                      dataTurno: insc.dataTurno,
                      vagaEquipeId: vagaRel?.equipeDiaId,
                      vagaEquipeNome: vagaRel?.equipeDiaNome || insc.equipeDiaNome,
                      escalaDataBase: activeIntersticio.escalaDataBase,
                      escalaEquipes: activeIntersticio.escalaEquipes,
                    }).equipeNome;
                    return (
                      <tr key={insc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{insc.servidorNome}</div>
                          <div className="text-xs font-mono text-slate-500">
                            QRA {insc.servidorQra}
                            {insc.disponibilidadeHoras ? (
                              <span className="text-emerald-700">
                                {' '}
                                · Disp. CEMAN: {insc.disponibilidadeHoras}h
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div className="font-medium">{insc.atividadeMissao || '—'}</div>
                          {insc.obs && (
                            <div className="text-xs text-slate-500">{insc.obs}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatDataTurnoCompleta(insc.dataTurno, eqDia)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {insc.horasSolicitadas}h
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText label={insc.status} tone={tone} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditInscricao(insc)}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                            title="Editar Inscrição"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete('inscricoesAbono', insc.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md ml-1"
                            title="Remover Inscrição"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {inscricoesDoIntersticio.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                        Nenhuma inscrição registrada neste interstício. Compartilhe o Link de
                        Inscrição ou execute a Distribuição Automática.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Criar/Editar Vaga de Abono */}
      <Modal
        open={vagaModalOpen}
        title={
          editingVaga
            ? 'Editar Vaga de Abono'
            : vagaModoLote
            ? `Criar Vagas em Lote — ${activeIntersticio?.nome || ''}`
            : `Criar Vaga de Abono — ${activeIntersticio?.nome || ''}`
        }
        onClose={() => setVagaModalOpen(false)}
      >
        <form onSubmit={handleSaveVaga} className="space-y-4">
          {vagaError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {vagaError}
            </div>
          )}

          {!editingVaga && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setVagaModoLote(false)}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  !vagaModoLote ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Vaga Única (Data Específica)
              </button>
              <button
                type="button"
                onClick={() => setVagaModoLote(true)}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  vagaModoLote ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Criação em Lote (Período)
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Atividade *</label>
            <input
              type="text"
              required
              value={vagaAtividade}
              onChange={(e) => setVagaAtividade(e.target.value)}
              onBlur={() => setVagaAtividade((v) => normalizeTitleCase(v))}
              placeholder="Ex.: Capina / Limpeza"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {!editingVaga && vagaModoLote ? (
            <div className="space-y-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data Inicial do Lote *
                  </label>
                  <input
                    type="date"
                    required
                    value={loteDataInicio}
                    onChange={(e) => {
                      setLoteDataInicio(e.target.value);
                      if (loteDataFim < e.target.value) setLoteDataFim(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data Final do Lote *
                  </label>
                  <input
                    type="date"
                    required
                    min={loteDataInicio || undefined}
                    value={loteDataFim}
                    onChange={(e) => setLoteDataFim(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Dias da Semana do Turno
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setLoteDiasSemana([1, 2, 3, 4, 5])}
                      className="text-xs text-emerald-700 hover:underline"
                    >
                      Seg–Sex
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoteDiasSemana([0, 1, 2, 3, 4, 5, 6])}
                      className="text-xs text-emerald-700 hover:underline"
                    >
                      Todos
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_LABELS.map((item) => {
                    const active = loteDiasSemana.includes(item.day);
                    return (
                      <button
                        key={item.day}
                        type="button"
                        onClick={() => toggleLoteDiaSemana(item.day)}
                        className={`py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2 font-mono">
                Prévia do lote: <strong>{loteDatasGeradas.length}</strong> registro(s) de turno ×{' '}
                <strong>{Math.max(1, Number(vagaQtd) || 1)}</strong> vaga(s) ={' '}
                <strong>
                  {loteDatasGeradas.length * Math.max(1, Math.floor(Number(vagaQtd) || 1))}
                </strong>{' '}
                posto(s) ({consumoPrevistoVaga.totalNovo}h totais).
              </div>
            </div>
          ) : null}

          <div
            className={`grid grid-cols-1 ${
              !editingVaga && vagaModoLote ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
            } gap-4`}
          >
            {(!vagaModoLote || editingVaga) && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Data do Turno *
                </label>
                <input
                  type="date"
                  required
                  value={vagaDataTurno}
                  onChange={(e) => setVagaDataTurno(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Equipe do Dia (Plantão)
              </label>
              <select
                value={vagaEquipeDiaId}
                onChange={(e) => setVagaEquipeDiaId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="">
                  {activeIntersticio?.escalaEquipes?.length
                    ? 'Automática (Escala do Interstício)'
                    : 'Sem equipe vinculada'}
                </option>
                {state.equipes.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {formatShortTeamName(eq.nome)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hora Início</label>
              <input
                type="time"
                value={vagaHoraInicio}
                onChange={(e) => setVagaHoraInicio(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horas por Vaga (padrão 10h) *
              </label>
              <input
                type="number"
                min={1}
                max={48}
                required
                value={vagaHorasPorVaga}
                onChange={(e) => setVagaHorasPorVaga(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantidade de Vagas (padrão 1) *
              </label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={vagaQtd}
                onChange={(e) => setVagaQtd(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs font-mono ${
              consumoPrevistoVaga.restanteApos < 0
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            Saldo atual do interstício: <strong>{saldoHorasIntersticio}h</strong> · Impacto desta
            operação: <strong>{consumoPrevistoVaga.consumoLiquido >= 0 ? '+' : ''}{consumoPrevistoVaga.consumoLiquido}h</strong>{' '}
            · Saldo após salvar: <strong>{consumoPrevistoVaga.restanteApos}h</strong>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
            <textarea
              rows={2}
              value={vagaObs}
              onChange={(e) => setVagaObs(e.target.value)}
              placeholder="Detalhes do turno ou orientações aos inscritos..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVagaModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={vagaSaving || consumoPrevistoVaga.restanteApos < 0}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {vagaSaving
                ? 'Salvando...'
                : !editingVaga && vagaModoLote
                ? `Criar ${loteDatasGeradas.length} Turno(s) em Lote`
                : 'Salvar Vaga de Abono'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Distribuição Automática de Vagas */}
      <Modal
        open={distModalOpen}
        title={`Distribuição Automática — ${distTargetInt?.nome || ''}`}
        onClose={() => setDistModalOpen(false)}
      >
        <div className="space-y-4">
          {distError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {distError}
            </div>
          )}

          {distPreviewStats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Vagas Criadas</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                  {distPreviewStats.totalPostos}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-xs text-emerald-700">Já Confirmados</div>
                <div className="text-lg font-bold font-mono text-emerald-900 mt-0.5 tabular-nums">
                  {distPreviewStats.confirmados}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                <div className="text-xs text-amber-800">Pendentes / Reserva</div>
                <div className="text-lg font-bold font-mono text-amber-900 mt-0.5 tabular-nums">
                  {distPreviewStats.pendentes}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Postos Livres</div>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                  {distPreviewStats.postosAbertos}
                </div>
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
            <p className="font-semibold text-slate-900">Critérios da distribuição automática:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Promove inscrições pendentes (<strong>Inscrito</strong> antes de{' '}
                <strong>Reserva</strong>) para <strong>Confirmado</strong> até preencher cada vaga.
              </li>
              <li>
                Prioriza servidores em situação <strong>Ativo</strong>, com menor carga horária no
                interstício e evitando sobreposição na mesma data.
              </li>
            </ul>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={preencherOciosas}
              onChange={(e) => setPreencherOciosas(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-700">
              <strong className="block text-slate-900">
                Preencher postos ociosos por rodízio automático
              </strong>
              Aloca servidores ativos disponíveis ({distPreviewStats?.servidoresAtivos || 0}{' '}
              ativos) por ordem de menor carga horária nos postos que permanecerem sem inscritos.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDistModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={distRunning || !distPreviewStats || distPreviewStats.totalPostos === 0}
              onClick={handleExecutarDistribuicao}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{distRunning ? 'Distribuindo...' : 'Executar Distribuição'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Edição Administrativa de Inscrição Existente */}
      <Modal
        open={inscModalOpen}
        title="Editar Inscrição de Abono"
        onClose={() => {
          setInscModalOpen(false);
          setEditingInsc(null);
        }}
      >
        <form onSubmit={handleSaveEditInscricao} className="space-y-4">
          {inscError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {inscError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Vaga de Abono
            </label>
            <select
              value={vagaIdSelecionada}
              onChange={(e) => handleSelectVagaInEditModal(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">Sem vaga específica</option>
              {vagasDoIntersticio.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.atividade} ({formatDateBR(v.dataTurno)} · {v.horasPorVaga}h)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Servidor</label>
            <select
              disabled
              value={servidorId}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-slate-100"
            >
              {state.servidores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.qra} — {s.nome} ({s.situacao})
                </option>
              ))}
            </select>
          </div>

          {selectedServidorObj && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                selectedServidorObj.situacao === 'Ativo'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {selectedServidorObj.situacao === 'Ativo' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">
                  Situação atual: {selectedServidorObj.situacao}
                </div>
                {selectedServidorObj.penalizacaoBonificacao && (
                  <div className="mt-0.5">
                    Obs. funcional: {selectedServidorObj.penalizacaoBonificacao}
                  </div>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Atividade *</label>
            <input
              type="text"
              required
              value={atividadeMissao}
              onChange={(e) => setAtividadeMissao(e.target.value)}
              onBlur={() => setAtividadeMissao((v) => normalizeTitleCase(v))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data do Turno *
              </label>
              <input
                type="date"
                required
                value={dataTurno}
                onChange={(e) => setDataTurno(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horas Solicitadas *
              </label>
              <input
                type="number"
                min={1}
                max={48}
                required
                value={horasSolicitadas}
                onChange={(e) => setHorasSolicitadas(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={statusInsc}
                onChange={(e) => setStatusInsc(e.target.value as StatusInscricao)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {STATUS_INSCRICAO.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
            <textarea
              rows={2}
              value={obsInsc}
              onChange={(e) => setObsInsc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setInscModalOpen(false);
                setEditingInsc(null);
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={inscSaving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {inscSaving ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Escala de Equipes do Plantão */}
      <Modal
        open={escalaModalOpen}
        title={`Escala de Equipes do Dia — ${activeIntersticio?.nome || ''}`}
        onClose={() => setEscalaModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveEscala} className="space-y-4">
          {escalaError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {escalaError}
            </div>
          )}

          <p className="text-xs text-slate-600">
            Configure a sequência rotativa das equipes de plantão (ex.: Alpha → Bravo → Charlie →
            Delta) e a data em que a 1ª equipe da lista está de serviço. Todas as vagas sem equipe
            manual exibirão o dia da semana e a equipe do dia automaticamente.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Data Base (1ª equipe da sequência em serviço) *
            </label>
            <input
              type="date"
              required
              value={escalaDataBase}
              onChange={(e) => setEscalaDataBase(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Equipes Disponíveis (clique para incluir/remover)
            </label>
            <div className="flex flex-wrap gap-2">
              {state.equipes.map((eq) => {
                const selected = escalaEquipesSeq.some((item) => item.id === eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => toggleEscalaEquipe(eq)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {formatShortTeamName(eq.nome)}
                  </button>
                );
              })}
            </div>
          </div>

          {escalaEquipesSeq.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700">
                Ordem do Ciclo ({escalaEquipesSeq.length} equipe
                {escalaEquipesSeq.length === 1 ? '' : 's'})
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-slate-50">
                {escalaEquipesSeq.map((item, idx) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-emerald-700">#{idx + 1}</span>
                      <span className="font-semibold text-slate-900">{item.nome}</span>
                      {idx === 0 && (
                        <span className="text-slate-500 font-mono">
                          ({formatDateBR(escalaDataBase)})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveEscalaEquipe(idx, -1)}
                        className="px-2 py-0.5 text-slate-600 bg-white border border-slate-200 rounded disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === escalaEquipesSeq.length - 1}
                        onClick={() => moveEscalaEquipe(idx, 1)}
                        className="px-2 py-0.5 text-slate-600 bg-white border border-slate-200 rounded disabled:opacity-40"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {escalaDataBase && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <div className="font-semibold">Prévia dos próximos dias:</div>
                  <div className="flex flex-wrap gap-2 font-mono">
                    {Array.from({ length: Math.min(5, Math.max(4, escalaEquipesSeq.length + 1)) }, (_, offset) => {
                      const [by, bm, bd] = escalaDataBase.split('-').map(Number);
                      const d = new Date(by, bm - 1, bd + offset);
                      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      const eqRes = resolveEquipeDoDia({
                        dataTurno: iso,
                        escalaDataBase,
                        escalaEquipes: escalaEquipesSeq,
                      });
                      return (
                        <span
                          key={iso}
                          className="px-2 py-1 bg-white border border-emerald-200 rounded text-[11px]"
                        >
                          {formatDataTurnoCompleta(iso, eqRes.equipeNome)}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEscalaModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={escalaSaving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {escalaSaving ? 'Salvando...' : 'Salvar Escala do Interstício'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
