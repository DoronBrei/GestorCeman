import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  GanttChartSquare,
  Link2,
  MapPin,
  Smartphone,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import {
  buildFieldReportLink,
  formatDateBR,
  getTeamColorToken,
  todayIso,
} from '../lib/utils';
import { Missao, STATUS_MISSAO, TeamColorToken } from '../types/ceman';
import { EmptyState, Modal, SectionHeader, StatusText } from './ui/Primitives';

interface CalendarioViewProps {
  state: CemanState;
  onIrParaMissoes: () => void;
  onAbrirRelatorioMissao: (missaoId: string) => void;
  onAbrirRelatorioCampo: (missaoId: string) => void;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${pad2(monthZeroBased + 1)}-${pad2(day)}`;
}

export function CalendarioView({
  state,
  onIrParaMissoes,
  onAbrirRelatorioMissao,
  onAbrirRelatorioCampo,
}: CalendarioViewProps) {
  const initialDate = useMemo(() => {
    const today = todayIso();
    const [y, m] = today.split('-').map(Number);
    return { year: y || 2026, month: (m || 12) - 1 };
  }, []);

  const [year, setYear] = useState(initialDate.year);
  const [month, setMonth] = useState(initialDate.month);
  const [viewMode, setViewMode] = useState<'grade' | 'processos'>('grade');
  const [equipeFilter, setEquipeFilter] = useState<string>('todas');
  const [statusFilter, setStatusFilter] = useState<string>('todas');
  const [selectedMissao, setSelectedMissao] = useState<Missao | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const teamLookup = useMemo(() => {
    const map = new Map<string, { nome: string; cor: TeamColorToken }>();
    state.equipesTrabalho.forEach((et, idx) => {
      map.set(et.id, {
        nome: et.nome,
        cor: getTeamColorToken(et.cor, idx),
      });
    });
    return map;
  }, [state.equipesTrabalho]);

  const fallbackTeamColor = getTeamColorToken('slate', 7);

  const filteredMissions = useMemo(() => {
    return state.missoes.filter((m) => {
      const eqOk =
        equipeFilter === 'todas' ||
        (equipeFilter === 'sem_equipe' ? !m.equipeTrabalhoId : m.equipeTrabalhoId === equipeFilter);
      const stOk = statusFilter === 'todas' || m.status === statusFilter;
      return eqOk && stOk;
    });
  }, [state.missoes, equipeFilter, statusFilter]);

  const normalizedRanges = useMemo(() => {
    return filteredMissions.map((m) => {
      const start = m.dataInicioPrevisto || m.dataPedido || todayIso();
      const endRaw = m.prazoPrevisto || start;
      const end = endRaw >= start ? endRaw : start;
      return { missao: m, start, end };
    });
  }, [filteredMissions]);

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);
  const firstWeekday = useMemo(() => new Date(year, month, 1).getDay(), [year, month]);

  const monthStartIso = toIsoDate(year, month, 1);
  const monthEndIso = toIsoDate(year, month, daysInMonth);

  const missionsInMonth = useMemo(() => {
    return normalizedRanges.filter(({ start, end }) => end >= monthStartIso && start <= monthEndIso);
  }, [normalizedRanges, monthStartIso, monthEndIso]);

  const calendarCells = useMemo(() => {
    const cells: { day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(year, month, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [year, month, daysInMonth, firstWeekday]);

  const goPrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const [y, m] = todayIso().split('-').map(Number);
    if (y && m) {
      setYear(y);
      setMonth(m - 1);
    }
  };

  const jumpToFirstMissionMonth = () => {
    const first = normalizedRanges[0];
    if (!first) return;
    const [y, m] = first.start.split('-').map(Number);
    if (y && m) {
      setYear(y);
      setMonth(m - 1);
    }
  };

  const handleCopyLink = async (missaoId: string) => {
    const link = buildFieldReportLink(missaoId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(missaoId);
      setTimeout(() => setCopiedId((p) => (p === missaoId ? null : p)), 2500);
    } catch {
      setCopiedId(null);
    }
  };

  const todayStr = todayIso();

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Calendário (Gestão de Processos)"
        subtitle="Plotagem automática de início previsto e prazo das missões com diferenciação de cor por equipe de trabalho."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('grade')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'grade' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Grade Mensal</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('processos')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  viewMode === 'processos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <GanttChartSquare className="w-3.5 h-3.5" />
                <span>Linha de Processos</span>
              </button>
            </div>
          </div>
        }
      />

      {/* Controles de Mês e Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-[180px] text-center font-display font-bold text-base text-slate-900">
              {MONTHS_PT[month]} <span className="font-mono text-slate-500">{year}</span>
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="ml-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Hoje
            </button>
            {missionsInMonth.length === 0 && normalizedRanges.length > 0 && (
              <button
                type="button"
                onClick={jumpToFirstMissionMonth}
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg"
              >
                Ir para missão cadastrada
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={equipeFilter}
              onChange={(e) => setEquipeFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="todas">Todas as Equipes de Trabalho</option>
              {state.equipesTrabalho.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nome}
                </option>
              ))}
              <option value="sem_equipe">Sem equipe designada</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="todas">Todos os Status</option>
              {STATUS_MISSAO.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Legenda de Cores por Equipe de Trabalho */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-slate-500">Equipes de Trabalho:</span>
          {state.equipesTrabalho.map((et) => {
            const info = teamLookup.get(et.id);
            if (!info) return null;
            const count = missionsInMonth.filter((m) => m.missao.equipeTrabalhoId === et.id).length;
            return (
              <button
                key={et.id}
                type="button"
                onClick={() => setEquipeFilter((prev) => (prev === et.id ? 'todas' : et.id))}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
                  equipeFilter === et.id
                    ? `${info.cor.bg} ${info.cor.border} ${info.cor.text}`
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${info.cor.dot}`} />
                <span>{et.nome}</span>
                <span className="font-mono text-[11px] opacity-75">({count})</span>
              </button>
            );
          })}
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-600">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${fallbackTeamColor.dot}`} />
            <span>Sem equipe</span>
          </span>
        </div>
      </div>

      {state.missoes.length === 0 ? (
        <EmptyState
          title="Nenhuma missão para plotar no calendário"
          description="Cadastre missões com data de início prevista, prazo e equipe de trabalho para visualizá-las aqui."
          actionLabel="Cadastrar Missão"
          onAction={onIrParaMissoes}
        />
      ) : viewMode === 'grade' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                className="px-2 py-2.5 text-center text-xs font-semibold text-slate-600 border-r last:border-r-0 border-slate-200"
              >
                {dayName}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="min-h-[112px] bg-slate-50/50" />;
              }
              const dayMissions = missionsInMonth.filter(
                ({ start, end }) => cell.iso! >= start && cell.iso! <= end
              );
              const isToday = cell.iso === todayStr;

              return (
                <div
                  key={cell.iso}
                  className={`min-h-[120px] p-1.5 sm:p-2 flex flex-col gap-1 ${
                    isToday ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono tabular-nums px-1.5 py-0.5 rounded ${
                        isToday
                          ? 'bg-emerald-700 text-white font-bold'
                          : 'text-slate-600 font-medium'
                      }`}
                    >
                      {pad2(cell.day)}
                    </span>
                    {dayMissions.length > 0 && (
                      <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {dayMissions.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-[110px]">
                    {dayMissions.map(({ missao, start, end }) => {
                      const team = missao.equipeTrabalhoId
                        ? teamLookup.get(missao.equipeTrabalhoId)
                        : undefined;
                      const cor = team?.cor || fallbackTeamColor;
                      const isStart = cell.iso === start;
                      const isEnd = cell.iso === end;

                      return (
                        <button
                          key={missao.id}
                          type="button"
                          onClick={() => setSelectedMissao(missao)}
                          className={`w-full text-left px-1.5 py-1 rounded border text-[11px] leading-tight transition-opacity hover:opacity-90 ${cor.bg} ${cor.border} ${cor.text}`}
                          title={`${missao.titulo} — ${missao.local || ''} (${missao.status})`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${cor.dot}`} />
                            <span className="font-semibold truncate">{missao.titulo}</span>
                          </div>
                          {(isStart || isEnd) && (
                            <div className="text-[10px] opacity-80 truncate pl-3">
                              {missao.local || 'Sem local'} · {missao.status}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Linha de Processos (Gantt Mensal) */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {missionsInMonth.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhuma missão prevista para {MONTHS_PT[month]} de {year}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[920px]">
                <div className="grid grid-cols-[260px_1fr] bg-slate-50 border-b border-slate-200 text-xs text-slate-500 font-medium">
                  <div className="px-4 py-2.5 border-r border-slate-200">
                    Missão / Equipe / Local
                  </div>
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: `repeat(${daysInMonth}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                      const iso = toIsoDate(year, month, d);
                      const isToday = iso === todayStr;
                      return (
                        <div
                          key={d}
                          className={`py-2.5 text-center font-mono text-[11px] border-r last:border-r-0 border-slate-200 tabular-nums ${
                            isToday ? 'bg-emerald-100 text-emerald-900 font-bold' : ''
                          }`}
                        >
                          {pad2(d)}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {missionsInMonth.map(({ missao, start, end }) => {
                    const team = missao.equipeTrabalhoId
                      ? teamLookup.get(missao.equipeTrabalhoId)
                      : undefined;
                    const cor = team?.cor || fallbackTeamColor;

                    const clampedStart = start < monthStartIso ? monthStartIso : start;
                    const clampedEnd = end > monthEndIso ? monthEndIso : end;
                    const startDay = Number(clampedStart.slice(8, 10));
                    const endDay = Number(clampedEnd.slice(8, 10));
                    const spanCols = Math.max(1, endDay - startDay + 1);

                    return (
                      <div
                        key={missao.id}
                        className="grid grid-cols-[260px_1fr] items-center hover:bg-slate-50/70"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedMissao(missao)}
                          className="px-4 py-3 text-left border-r border-slate-200 min-w-0"
                        >
                          <div className="font-medium text-xs text-slate-900 truncate">
                            {missao.titulo}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${cor.dot}`} />
                            <span className="truncate">{team?.nome || 'Sem equipe'}</span>
                            <span>·</span>
                            <span className="truncate">{missao.local || '—'}</span>
                          </div>
                        </button>

                        <div
                          className="grid relative py-2 px-0.5 items-center"
                          style={{ gridTemplateColumns: `repeat(${daysInMonth}, minmax(0, 1fr))` }}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedMissao(missao)}
                            style={{
                              gridColumn: `${startDay} / span ${spanCols}`,
                            }}
                            className={`h-8 px-2.5 rounded-md border flex items-center justify-between gap-2 text-xs font-medium truncate transition-opacity hover:opacity-90 ${cor.bg} ${cor.border} ${cor.text}`}
                            title={`${missao.titulo} (${formatDateBR(start)} a ${formatDateBR(end)})`}
                          >
                            <span className="truncate font-semibold">{missao.titulo}</span>
                            <span className="font-mono text-[10px] shrink-0 opacity-80">
                              {missao.status}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Detalhe da Missão Plotada */}
      <Modal
        open={Boolean(selectedMissao)}
        title={selectedMissao ? selectedMissao.titulo : 'Detalhes da Missão'}
        onClose={() => setSelectedMissao(null)}
        maxWidth="max-w-xl"
      >
        {selectedMissao && (() => {
          const team = selectedMissao.equipeTrabalhoId
            ? teamLookup.get(selectedMissao.equipeTrabalhoId)
            : undefined;
          const cor = team?.cor || fallbackTeamColor;
          const tone =
            selectedMissao.status === 'Finalizada'
              ? 'success'
              : selectedMissao.status === 'Em Andamento'
              ? 'warning'
              : 'neutral';
          const isCopied = copiedId === selectedMissao.id;

          return (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-xs font-medium ${cor.bg} ${cor.border} ${cor.text}`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${cor.dot}`} />
                  <span>{team?.nome || 'Sem equipe designada'}</span>
                </div>
                <StatusText label={selectedMissao.status} tone={tone} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Local</span>
                  </div>
                  <div className="font-medium text-slate-900 mt-1">
                    {selectedMissao.local || 'Não informado'}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Previsão de Execução</div>
                  <div className="font-mono font-medium text-slate-900 mt-1 tabular-nums">
                    {formatDateBR(selectedMissao.dataInicioPrevisto || selectedMissao.dataPedido)} até{' '}
                    {formatDateBR(selectedMissao.prazoPrevisto || selectedMissao.dataInicioPrevisto)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Solicitante / Responsável</div>
                  <div className="font-medium text-slate-900 mt-1">
                    {selectedMissao.solicitante} · {selectedMissao.responsavelPedido}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-slate-500">Processo Suite</div>
                  <div className="font-mono font-medium text-slate-900 mt-1">
                    {selectedMissao.suite || '—'}
                  </div>
                </div>
              </div>

              {selectedMissao.descricao && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900 mb-1">Descrição</div>
                  {selectedMissao.descricao}
                </div>
              )}

              <div className="pt-2 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyLink(selectedMissao.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border ${
                    isCopied
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {isCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Link Mobile Copiado!' : 'Copiar Link Mobile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedMissao.id;
                    setSelectedMissao(null);
                    onAbrirRelatorioCampo(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Abrir Relatório Móvel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedMissao.id;
                    setSelectedMissao(null);
                    onAbrirRelatorioMissao(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Relatório Interno</span>
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
