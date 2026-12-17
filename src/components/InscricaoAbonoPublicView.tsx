import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { CemanState } from '../hooks/useCemanData';
import { db } from '../lib/firebase';
import { useTableSort } from '../lib/tableSort';
import {
  formatDataTurnoCompleta,
  formatDateBR,
  formatShortTeamName,
  isSameEquipe,
  resolveEquipeDoDia,
} from '../lib/utils';
import {
  InscricaoAbono,
  Intersticio,
  TipoPessoaOperacional,
  VagaAbono,
  ValidacaoCampo,
} from '../types/ceman';
import { Modal, SortableTh, StatusText } from './ui/Primitives';

interface InscricaoAbonoPublicViewProps {
  state: CemanState;
  initialIntersticioId?: string;
  canReturnToPanel: boolean;
  onBackToApp?: () => void;
  onValidarPessoa: (
    tipo: TipoPessoaOperacional,
    codigo: string
  ) => Promise<ValidacaoCampo | null>;
  onRegistrarInscricao: (params: {
    intersticio: Intersticio;
    vaga: VagaAbono;
    servidorId: string;
    servidorNome: string;
    servidorQra: string;
    disponibilidadeHoras?: number;
    equipeDiaNome?: string;
  }) => Promise<{ id: string; status: 'Inscrito' | 'Reserva' }>;
  onCancelarInscricao: (inscricaoId: string) => Promise<void>;
}

function extractQraFromIdentificacao(identificacao: string, fallback: string): string {
  const match = identificacao.match(/^QRA\s+([^·]+?)\s*·/i);
  if (match && match[1]) {
    return match[1].trim().toUpperCase();
  }
  return fallback.trim().toUpperCase() || 'SERV';
}

export function InscricaoAbonoPublicView({
  state,
  initialIntersticioId,
  canReturnToPanel,
  onBackToApp,
  onValidarPessoa,
  onRegistrarInscricao,
  onCancelarInscricao,
}: InscricaoAbonoPublicViewProps) {
  const { user, isAdmin, isAuthorized } = useAuth();
  const canReadAll = Boolean(user && (isAdmin || isAuthorized));

  // Identificação do servidor (Matrícula) — funciona em guia anônima sem login Google
  const [matriculaInput, setMatriculaInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [validatedPerson, setValidatedPerson] = useState<ValidacaoCampo | null>(null);

  // Catálogos carregados do Firestore
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [intersticios, setIntersticios] = useState<Intersticio[]>([]);
  const [vagas, setVagas] = useState<VagaAbono[]>([]);
  const [inscricoes, setInscricoes] = useState<InscricaoAbono[]>([]);
  const [selectedIntId, setSelectedIntId] = useState(initialIntersticioId || '');

  // Interação de inscrição
  const [disponibilidadeHorasInput, setDisponibilidadeHorasInput] = useState('');
  const [confirmAlertModal, setConfirmAlertModal] = useState<{
    vaga: VagaAbono;
    equipeDiaNome?: string;
  } | null>(null);
  const [submittingVagaId, setSubmittingVagaId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const loadPublicCatalogs = useCallback(async () => {
    setLoadingCatalogs(true);
    setCatalogError('');
    try {
      if (canReadAll && state.intersticios.length > 0) {
        const ativos = state.intersticios.filter(
          (i) => i.status === 'Aberto' || i.status === 'Em Execução'
        );
        setIntersticios(ativos);
        setVagas(state.vagasAbono);
        setInscricoes(state.inscricoes);
        setSelectedIntId((prev) => {
          if (prev && ativos.some((i) => i.id === prev)) return prev;
          if (initialIntersticioId && ativos.some((i) => i.id === initialIntersticioId)) {
            return initialIntersticioId;
          }
          return ativos[0]?.id || '';
        });
        return;
      }

      const [intSnap, vagasSnap, inscSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'intersticios'),
            where('status', 'in', ['Aberto', 'Em Execução']),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'vagasAbono'), where('horasPorVaga', '>', 0), limit(250))),
        getDocs(
          query(
            collection(db, 'inscricoesAbono'),
            where('status', 'in', ['Inscrito', 'Confirmado', 'Reserva', 'Cancelado']),
            limit(250)
          )
        ),
      ]);

      const intsLoaded = intSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Intersticio, 'id'>) }) as Intersticio)
        .sort((a, b) => (b.dataInicio || '').localeCompare(a.dataInicio || ''));
      const vagasLoaded = vagasSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<VagaAbono, 'id'>) }) as VagaAbono)
        .sort((a, b) => (a.dataTurno || '').localeCompare(b.dataTurno || ''));
      const inscLoaded = inscSnap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<InscricaoAbono, 'id'>) }) as InscricaoAbono
      );

      setIntersticios(intsLoaded);
      setVagas(vagasLoaded);
      setInscricoes(inscLoaded);
      setSelectedIntId((prev) => {
        if (prev && intsLoaded.some((i) => i.id === prev)) return prev;
        if (initialIntersticioId && intsLoaded.some((i) => i.id === initialIntersticioId)) {
          return initialIntersticioId;
        }
        return intsLoaded[0]?.id || '';
      });
    } catch (err) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os interstícios e vagas de abono.'
      );
    } finally {
      setLoadingCatalogs(false);
    }
  }, [canReadAll, state.intersticios, state.vagasAbono, state.inscricoes, initialIntersticioId]);

  useEffect(() => {
    if (validatedPerson) {
      loadPublicCatalogs();
    }
  }, [validatedPerson, loadPublicCatalogs]);

  const handleValidarMatricula = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');
    setValidating(true);
    try {
      const res = await onValidarPessoa('servidor', matriculaInput);
      if (!res) {
        setValidationError(
          'Matrícula não encontrada na base CEMAN. Confira o número ou solicite atualização ao gestor.'
        );
        return;
      }
      if (!res.ativo) {
        setValidationError(
          `${res.nomeExibicao} está com situação funcional inativa para inscrição em horas abono.`
        );
        return;
      }
      setValidatedPerson(res);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Erro ao validar matrícula do servidor.'
      );
    } finally {
      setValidating(false);
    }
  };

  const handleTrocarServidor = () => {
    setValidatedPerson(null);
    setMatriculaInput('');
    setActionError('');
    setActionSuccess('');
  };

  const activeIntersticio = useMemo(
    () => intersticios.find((i) => i.id === selectedIntId) || intersticios[0] || null,
    [intersticios, selectedIntId]
  );

  const vagasDoIntersticio = useMemo(() => {
    if (!activeIntersticio) return [];
    return vagas.filter((v) => v.intersticioId === activeIntersticio.id);
  }, [vagas, activeIntersticio]);

  const inscricoesDoIntersticio = useMemo(() => {
    if (!activeIntersticio) return [];
    return inscricoes.filter((i) => i.intersticioId === activeIntersticio.id);
  }, [inscricoes, activeIntersticio]);

  const ocupacaoPorVaga = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of inscricoesDoIntersticio) {
      if (i.vagaId && (i.status === 'Inscrito' || i.status === 'Confirmado')) {
        map.set(i.vagaId, (map.get(i.vagaId) || 0) + 1);
      }
    }
    return map;
  }, [inscricoesDoIntersticio]);

  const minhasInscricoesPorVaga = useMemo(() => {
    const map = new Map<string, InscricaoAbono>();
    if (!validatedPerson) return map;
    for (const i of inscricoesDoIntersticio) {
      if (i.servidorId === validatedPerson.pessoaId && i.vagaId && i.status !== 'Cancelado') {
        map.set(i.vagaId, i);
      }
    }
    return map;
  }, [inscricoesDoIntersticio, validatedPerson]);

  const servidorEquipe = useMemo(() => {
    if (!validatedPerson) return { id: '', nome: '' };
    if (validatedPerson.equipeNome || validatedPerson.equipeId) {
      return {
        id: validatedPerson.equipeId || '',
        nome: formatShortTeamName(validatedPerson.equipeNome || ''),
      };
    }
    const srv = state.servidores.find((s) => s.id === validatedPerson.pessoaId);
    if (srv) {
      const eq = state.equipes.find((e) => e.id === srv.equipeId);
      return {
        id: srv.equipeId,
        nome: formatShortTeamName(eq?.nome || ''),
      };
    }
    return { id: '', nome: '' };
  }, [validatedPerson, state.servidores, state.equipes]);

  const minhasInscricoesLista = useMemo(() => {
    if (!validatedPerson) return [];
    return inscricoesDoIntersticio.filter((i) => i.servidorId === validatedPerson.pessoaId);
  }, [inscricoesDoIntersticio, validatedPerson]);

  const horasJaSolicitadas = useMemo(
    () =>
      minhasInscricoesLista
        .filter((i) => i.status !== 'Cancelado')
        .reduce((acc, i) => acc + (Number(i.horasSolicitadas) || 0), 0),
    [minhasInscricoesLista]
  );

  const dispHorasNum = useMemo(() => {
    const parsed = Number(disponibilidadeHorasInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [disponibilidadeHorasInput]);

  useEffect(() => {
    if (disponibilidadeHorasInput) return;
    const prevDisp = minhasInscricoesLista.find((i) => (i.disponibilidadeHoras || 0) > 0)?.disponibilidadeHoras;
    if (prevDisp) {
      setDisponibilidadeHorasInput(String(prevDisp));
    }
  }, [minhasInscricoesLista, disponibilidadeHorasInput]);

  const vagasComMeta = useMemo(() => {
    return vagasDoIntersticio.map((v) => {
      const equipeDiaObj = resolveEquipeDoDia({
        dataTurno: v.dataTurno,
        vagaEquipeId: v.equipeDiaId,
        vagaEquipeNome: v.equipeDiaNome,
        escalaDataBase: activeIntersticio?.escalaDataBase,
        escalaEquipes: activeIntersticio?.escalaEquipes,
      });
      const isMesmaEquipe = Boolean(
        (servidorEquipe.id || servidorEquipe.nome) &&
          (equipeDiaObj.equipeId || equipeDiaObj.equipeNome) &&
          isSameEquipe(
            servidorEquipe.id,
            servidorEquipe.nome,
            equipeDiaObj.equipeId,
            equipeDiaObj.equipeNome
          )
      );
      return {
        vaga: v,
        equipeDiaNome: equipeDiaObj.equipeNome,
        isMesmaEquipe,
      };
    });
  }, [vagasDoIntersticio, activeIntersticio, servidorEquipe]);

  const totalAlertasMesmaEquipe = useMemo(
    () => vagasComMeta.filter((item) => item.isMesmaEquipe).length,
    [vagasComMeta]
  );

  const {
    sortedItems: sortedVagas,
    sortConfig: vagasSort,
    requestSort: requestVagasSort,
  } = useTableSort(
    vagasComMeta,
    {
      atividade: (item) => item.vaga.atividade,
      dataTurno: (item) => item.vaga.dataTurno,
      horaInicio: (item) => item.vaga.horaInicio || '',
      horasPorVaga: (item) => item.vaga.horasPorVaga,
      disponiveis: (item) =>
        Math.max(0, item.vaga.quantidadeVagas - (ocupacaoPorVaga.get(item.vaga.id) || 0)),
    },
    { key: 'dataTurno', direction: 'asc' }
  );

  const {
    sortedItems: sortedMinhasInscricoes,
    sortConfig: minhasSort,
    requestSort: requestMinhasSort,
  } = useTableSort(
    minhasInscricoesLista,
    {
      atividadeMissao: (i) => i.atividadeMissao || '',
      dataTurno: (i) => i.dataTurno,
      horasSolicitadas: (i) => i.horasSolicitadas,
      status: (i) => i.status,
    },
    { key: 'dataTurno', direction: 'asc' }
  );

  const executeInscrever = async (vaga: VagaAbono, equipeDiaNome?: string) => {
    if (!activeIntersticio || !validatedPerson) return;
    setActionError('');
    setActionSuccess('');
    setSubmittingVagaId(vaga.id);
    try {
      const qra = extractQraFromIdentificacao(validatedPerson.identificacao, matriculaInput);
      const dispVal = dispHorasNum > 0 ? Math.min(1000, Math.round(dispHorasNum)) : undefined;
      const res = await onRegistrarInscricao({
        intersticio: activeIntersticio,
        vaga,
        servidorId: validatedPerson.pessoaId,
        servidorNome: validatedPerson.nomeExibicao,
        servidorQra: qra,
        disponibilidadeHoras: dispVal,
        equipeDiaNome,
      });
      const dataCompleta = formatDataTurnoCompleta(vaga.dataTurno, equipeDiaNome);
      setActionSuccess(
        res.status === 'Inscrito'
          ? `Inscrição registrada em "${vaga.atividade}" (${dataCompleta} · ${vaga.horasPorVaga}h).`
          : `Vaga lotada no momento: você entrou na Lista de Reserva para "${vaga.atividade}" (${dataCompleta}).`
      );
      await loadPublicCatalogs();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Falha ao registrar inscrição.');
    } finally {
      setSubmittingVagaId(null);
    }
  };

  const handleClickInscrever = (vaga: VagaAbono, equipeDiaNome?: string, isMesmaEquipe?: boolean) => {
    if (isMesmaEquipe) {
      setConfirmAlertModal({ vaga, equipeDiaNome });
      return;
    }
    executeInscrever(vaga, equipeDiaNome);
  };

  const handleCancelar = async (insc: InscricaoAbono) => {
    setActionError('');
    setActionSuccess('');
    setCancelingId(insc.id);
    try {
      await onCancelarInscricao(insc.id);
      setActionSuccess(
        `Inscrição em "${insc.atividadeMissao || 'Abono'}" (${formatDateBR(insc.dataTurno)}) cancelada.`
      );
      await loadPublicCatalogs();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao cancelar inscrição.');
    } finally {
      setCancelingId(null);
    }
  };

  if (!validatedPerson) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col justify-center p-4 sm:p-6">
        <div className="w-full max-w-md mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                <CalendarClock className="w-4 h-4" />
                <span>Gestor CEMAN · Horas Abono</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                Inscrição em Vagas de Abono
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Acesso direto por matrícula funcional, sem necessidade de conta Google.
              </p>
            </div>
            {canReturnToPanel && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Painel</span>
              </button>
            )}
          </div>

          {validationError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          <form onSubmit={handleValidarMatricula} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Informe sua Matrícula Funcional *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={matriculaInput}
                onChange={(e) => setMatriculaInput(e.target.value)}
                placeholder="Ex.: 304112-0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={validating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-60 transition-colors"
            >
              {validating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validando matrícula...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Acessar Vagas Disponíveis</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Cabeçalho Fixo */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Inscrição em Vagas de Abono — CEMAN
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {validatedPerson.nomeExibicao} · {validatedPerson.identificacao}
                {servidorEquipe.nome ? ` · Equipe ${servidorEquipe.nome}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadPublicCatalogs}
              disabled={loadingCatalogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCatalogs ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={handleTrocarServidor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar Servidor</span>
            </button>
            {canReturnToPanel && onBackToApp && (
              <button
                type="button"
                onClick={onBackToApp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Painel</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-6">
        {catalogError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {catalogError}
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
        {actionSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {intersticios.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Nenhum interstício aberto para inscrições no momento.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Solicite à gestão CEMAN a abertura ou liberação do próximo interstício.
            </p>
          </div>
        ) : (
          <>
            {/* Seletor de Interstício e Disponibilidade de Horas na CEMAN */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Interstício de Abono
                  </label>
                  <select
                    value={activeIntersticio?.id || ''}
                    onChange={(e) => {
                      setSelectedIntId(e.target.value);
                      setActionError('');
                      setActionSuccess('');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {intersticios.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome} ({formatDateBR(item.dataInicio)} — {formatDateBR(item.dataFim)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Disponibilidade de horas a cumprir na CEMAN (h)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    step={1}
                    value={disponibilidadeHorasInput}
                    onChange={(e) => setDisponibilidadeHorasInput(e.target.value)}
                    placeholder="Ex.: 40"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    {dispHorasNum > 0 ? (
                      <>
                        Solicitado neste interstício: <strong>{horasJaSolicitadas}h</strong> ·{' '}
                        Saldo da disponibilidade:{' '}
                        <strong
                          className={
                            dispHorasNum - horasJaSolicitadas < 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }
                        >
                          {dispHorasNum - horasJaSolicitadas}h
                        </strong>
                      </>
                    ) : (
                      'Informe quantas horas possui disponíveis para cumprir na CEMAN neste interstício.'
                    )}
                  </p>
                </div>
              </div>

              {activeIntersticio && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500">Período</div>
                    <div className="text-xs font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
                      {formatDateBR(activeIntersticio.dataInicio)} —{' '}
                      {formatDateBR(activeIntersticio.dataFim)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Vagas Cadastradas</div>
                    <div className="text-sm font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
                      {vagasDoIntersticio.reduce((acc, v) => acc + v.quantidadeVagas, 0)} postos
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Minhas Inscrições Ativas</div>
                    <div className="text-sm font-mono font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {minhasInscricoesLista.filter((i) => i.status !== 'Cancelado').length}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Status do Interstício</div>
                    <div className="mt-0.5">
                      <StatusText
                        label={activeIntersticio.status}
                        tone={activeIntersticio.status === 'Aberto' ? 'success' : 'warning'}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Vagas Disponíveis */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Vagas de Abono Ofertadas ({vagasDoIntersticio.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Escolha o turno desejado e clique em Inscrever-se.
                  </p>
                </div>
              </div>

              {totalAlertasMesmaEquipe > 0 && servidorEquipe.nome && (
                <div className="mx-5 mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                  <span>
                    <strong>Atenção de Escala:</strong> há {totalAlertasMesmaEquipe} turno(s) em
                    datas cujo plantão é da sua equipe (<strong>{servidorEquipe.nome}</strong>).
                    Verifique os avisos na coluna Data do Turno antes de confirmar.
                  </span>
                </div>
              )}

              {vagasDoIntersticio.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhuma vaga cadastrada neste interstício até o momento.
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
                          label="Data do Turno"
                          sortKey="dataTurno"
                          sortConfig={vagasSort}
                          onSort={requestVagasSort}
                        />
                        <SortableTh
                          label="Hora Início"
                          sortKey="horaInicio"
                          sortConfig={vagasSort}
                          onSort={requestVagasSort}
                        />
                        <SortableTh
                          label="Carga"
                          sortKey="horasPorVaga"
                          sortConfig={vagasSort}
                          onSort={requestVagasSort}
                          align="right"
                        />
                        <SortableTh
                          label="Disponibilidade"
                          sortKey="disponiveis"
                          sortConfig={vagasSort}
                          onSort={requestVagasSort}
                          align="right"
                        />
                        <th className="px-4 py-3 font-medium text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedVagas.map(({ vaga: v, equipeDiaNome, isMesmaEquipe }) => {
                        const ocupadas = ocupacaoPorVaga.get(v.id) || 0;
                        const disponiveis = Math.max(0, v.quantidadeVagas - ocupadas);
                        const minha = minhasInscricoesPorVaga.get(v.id);
                        const busy = submittingVagaId === v.id;
                        const dataTurnoLabel = formatDataTurnoCompleta(v.dataTurno, equipeDiaNome);
                        return (
                          <tr
                            key={v.id}
                            className={
                              isMesmaEquipe
                                ? 'bg-amber-50/70 hover:bg-amber-50'
                                : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-900">{v.atividade}</div>
                              {v.obs && <div className="text-xs text-slate-500">{v.obs}</div>}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                              <div className="font-semibold">{dataTurnoLabel}</div>
                              {isMesmaEquipe && (
                                <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>
                                    Alerta: sua equipe ({servidorEquipe.nome || equipeDiaNome}) de
                                    serviço
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {v.horaInicio || '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                              {v.horasPorVaga}h
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  disponiveis > 0 ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {ocupadas} / {v.quantidadeVagas}
                              </span>
                              <div className="text-slate-500">
                                {disponiveis > 0 ? `${disponiveis} livre(s)` : 'Lista de Reserva'}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              {minha ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                  <ClipboardCheck className="w-4 h-4" />
                                  <span>{minha.status}</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleClickInscrever(v, equipeDiaNome, isMesmaEquipe)
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 ${
                                    isMesmaEquipe
                                      ? 'text-amber-950 bg-amber-200 hover:bg-amber-300'
                                      : disponiveis > 0
                                      ? 'text-white bg-emerald-700 hover:bg-emerald-800'
                                      : 'text-amber-900 bg-amber-100 hover:bg-amber-200'
                                  }`}
                                >
                                  {busy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <UserPlus className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {disponiveis > 0 ? 'Inscrever-se' : 'Entrar na Reserva'}
                                  </span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Minhas Inscrições */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">
                  Minhas Inscrições neste Interstício ({minhasInscricoesLista.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <SortableTh
                        label="Atividade"
                        sortKey="atividadeMissao"
                        sortConfig={minhasSort}
                        onSort={requestMinhasSort}
                      />
                      <SortableTh
                        label="Data Turno"
                        sortKey="dataTurno"
                        sortConfig={minhasSort}
                        onSort={requestMinhasSort}
                      />
                      <SortableTh
                        label="Horas"
                        sortKey="horasSolicitadas"
                        sortConfig={minhasSort}
                        onSort={requestMinhasSort}
                        align="right"
                      />
                      <SortableTh
                        label="Status"
                        sortKey="status"
                        sortConfig={minhasSort}
                        onSort={requestMinhasSort}
                      />
                      <th className="px-4 py-3 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedMinhasInscricoes.map((insc) => {
                      const canCancelOwn =
                        (insc.createdBy === `srv_${validatedPerson.pessoaId}` ||
                          Boolean(user && insc.createdBy === user.uid)) &&
                        (insc.status === 'Inscrito' || insc.status === 'Reserva');
                      const tone =
                        insc.status === 'Confirmado'
                          ? 'success'
                          : insc.status === 'Inscrito' || insc.status === 'Reserva'
                          ? 'warning'
                          : 'danger';
                      const vagaRel = insc.vagaId
                        ? vagasDoIntersticio.find((v) => v.id === insc.vagaId)
                        : undefined;
                      const eqDiaObj = resolveEquipeDoDia({
                        dataTurno: insc.dataTurno,
                        vagaEquipeId: vagaRel?.equipeDiaId,
                        vagaEquipeNome: vagaRel?.equipeDiaNome || insc.equipeDiaNome,
                        escalaDataBase: activeIntersticio?.escalaDataBase,
                        escalaEquipes: activeIntersticio?.escalaEquipes,
                      });
                      const isMesmaEq = Boolean(
                        (servidorEquipe.id || servidorEquipe.nome) &&
                          (eqDiaObj.equipeId || eqDiaObj.equipeNome) &&
                          isSameEquipe(
                            servidorEquipe.id,
                            servidorEquipe.nome,
                            eqDiaObj.equipeId,
                            eqDiaObj.equipeNome
                          )
                      );
                      return (
                        <tr key={insc.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            <div>{insc.atividadeMissao || 'Abono'}</div>
                            {insc.disponibilidadeHoras ? (
                              <div className="text-xs font-normal text-slate-500">
                                Disponibilidade CEMAN informada: {insc.disponibilidadeHoras}h
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            <div>{formatDataTurnoCompleta(insc.dataTurno, eqDiaObj.equipeNome)}</div>
                            {isMesmaEq && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-amber-800">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Mesma equipe do plantão</span>
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {insc.horasSolicitadas}h
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusText label={insc.status} tone={tone} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {canCancelOwn ? (
                              <button
                                type="button"
                                disabled={cancelingId === insc.id}
                                onClick={() => handleCancelar(insc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md disabled:opacity-60"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>
                                  {cancelingId === insc.id ? 'Cancelando...' : 'Cancelar'}
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {minhasInscricoesLista.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                          Você ainda não possui inscrições registradas neste interstício.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Modal de Alerta quando Equipe do Dia coincide com a Equipe do Servidor */}
      <Modal
        open={Boolean(confirmAlertModal)}
        title="Alerta: Equipe do Dia é a sua Equipe"
        onClose={() => setConfirmAlertModal(null)}
        maxWidth="max-w-md"
      >
        {confirmAlertModal && (
          <div className="space-y-4 text-sm">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Coincidência com seu plantão ordinário
                </div>
                <p>
                  A vaga <strong>{confirmAlertModal.vaga.atividade}</strong> em{' '}
                  <strong className="font-mono">
                    {formatDataTurnoCompleta(
                      confirmAlertModal.vaga.dataTurno,
                      confirmAlertModal.equipeDiaNome
                    )}
                  </strong>{' '}
                  está na data da sua equipe (
                  <strong>{servidorEquipe.nome || confirmAlertModal.equipeDiaNome}</strong>).
                </p>
                <p>Deseja prosseguir com a inscrição neste turno mesmo assim?</p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAlertModal(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmAlertModal;
                  setConfirmAlertModal(null);
                  executeInscrever(target.vaga, target.equipeDiaNome);
                }}
                className="px-4 py-2 text-xs font-semibold text-amber-950 bg-amber-200 hover:bg-amber-300 rounded-lg"
              >
                Confirmar Inscrição Mesmo Assim
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
