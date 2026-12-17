import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Clock,
  Database,
  FileText,
  Package,
  Users,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { formatDateBR, getDisponiveis } from '../lib/utils';
import { AppSection } from '../types/ceman';
import { SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface DashboardViewProps {
  state: CemanState;
  loading: boolean;
  onNavigate: (section: AppSection) => void;
  onNovoRelatorioMissao: () => void;
  onSeedInitial: () => Promise<void>;
}

export function DashboardView({
  state,
  loading,
  onNavigate,
  onNovoRelatorioMissao,
  onSeedInitial,
}: DashboardViewProps) {
  const [seeding, setSeeding] = useState(false);

  const totalHorasDisp = state.intersticios.reduce((s, i) => s + i.horasDisponibilizadas, 0);
  const totalHorasUsadas = state.intersticios.reduce((s, i) => s + i.horasUsadas, 0);
  const saldoHoras = Math.max(0, totalHorasDisp - totalHorasUsadas);

  const missoesSolicitadas = state.missoes.filter((m) => m.status === 'Solicitada').length;
  const missoesAndamento = state.missoes.filter((m) => m.status === 'Em Andamento').length;
  const missoesFinalizadas = state.missoes.filter((m) => m.status === 'Finalizada').length;

  const estTotal = state.materiais.reduce((s, m) => s + m.estoqueTotal, 0);
  const estUso = state.materiais.reduce((s, m) => s + m.qtdEmUso, 0);
  const estDanif = state.materiais.reduce((s, m) => s + m.qtdDanificados, 0);
  const estDisp = state.materiais.reduce((s, m) => s + getDisponiveis(m), 0);

  const isDatabaseEmpty =
    state.servidores.length === 0 &&
    state.missoes.length === 0 &&
    state.materiais.length === 0 &&
    state.intersticios.length === 0;

  const {
    sortedItems: sortedIntersticios,
    sortConfig: intSort,
    requestSort: requestIntSort,
  } = useTableSort(
    state.intersticios,
    {
      nome: (i) => i.nome,
      horasDisponibilizadas: (i) => i.horasDisponibilizadas,
      horasUsadas: (i) => i.horasUsadas,
      saldo: (i) => Math.max(0, i.horasDisponibilizadas - i.horasUsadas),
      status: (i) => i.status,
    },
    { key: 'nome', direction: 'asc' }
  );

  const {
    sortedItems: sortedMissoes,
    sortConfig: misSort,
    requestSort: requestMisSort,
  } = useTableSort(
    state.missoes,
    {
      titulo: (m) => m.titulo,
      solicitante: (m) => m.solicitante,
      dataPedido: (m) => m.dataPedido,
      status: (m) => m.status,
    },
    { key: 'dataPedido', direction: 'desc' }
  );

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedInitial();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Painel Operacional CEMAN"
        subtitle="Resumo integrado de horas de abono, frentes de manutenção/capina, efetivo e almoxarifado."
        action={
          isDatabaseEmpty && !loading ? (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? 'Carregando base...' : 'Carregar Base Inicial de Exemplo'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onNovoRelatorioMissao}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span>Novo Relatório de Missão</span>
            </button>
          )
        }
      />

      {/* Faixa de KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Saldo de Horas Abono</span>
            <Clock className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {saldoHoras}h
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {totalHorasDisp}h disponibilizadas · {totalHorasUsadas}h usadas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Missões Operacionais</span>
            <Briefcase className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {state.missoes.length}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {missoesSolicitadas} solicitadas · {missoesAndamento} em andamento · {missoesFinalizadas} finalizadas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Efetivo e Egressos</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {state.servidores.length + state.terceirizados.length + state.egressos.length}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {state.servidores.length} servidores · {state.terceirizados.length} terceirizados · {state.egressos.length} egressos
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Almoxarifado Disponível</span>
            <Package className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {estDisp} <span className="text-sm font-normal text-slate-500">/ {estTotal}</span>
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {estUso} em uso · {estDanif} danificados · {state.materiais.length} itens
          </div>
        </div>
      </div>

      {/* Acessos Rápidos */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('abonos')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 text-left transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Abonos e Vagas</div>
            <div className="text-xs text-slate-500">
              Criar vagas por atividade e acompanhar inscrições
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendario')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 text-left transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Calendário</div>
            <div className="text-xs text-slate-500">
              Cronograma de processos colorido por equipe de trabalho
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('frequencia-egressos')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 text-left transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Frequência e Avaliação</div>
            <div className="text-xs text-slate-500">
              Chamada de egressos (5 estrelas) e conferência de material
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('almoxarifado')}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 text-left transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">Movimentação de Estoque</div>
            <div className="text-xs text-slate-500">
              Entradas, empréstimos, baixas permanentes e avarias motivadas
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </div>

      {/* Tabelas Operacionais */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Interstícios de Abono</h2>
            <button
              type="button"
              onClick={() => onNavigate('intersticios')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Gerenciar todos
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Interstício"
                    sortKey="nome"
                    sortConfig={intSort}
                    onSort={requestIntSort}
                  />
                  <SortableTh
                    label="Disp."
                    sortKey="horasDisponibilizadas"
                    sortConfig={intSort}
                    onSort={requestIntSort}
                    align="right"
                  />
                  <SortableTh
                    label="Usada"
                    sortKey="horasUsadas"
                    sortConfig={intSort}
                    onSort={requestIntSort}
                    align="right"
                  />
                  <SortableTh
                    label="Saldo"
                    sortKey="saldo"
                    sortConfig={intSort}
                    onSort={requestIntSort}
                    align="right"
                  />
                  <SortableTh
                    label="Status"
                    sortKey="status"
                    sortConfig={intSort}
                    onSort={requestIntSort}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedIntersticios.slice(0, 5).map((int) => {
                  const saldo = Math.max(0, int.horasDisponibilizadas - int.horasUsadas);
                  const tone =
                    int.status === 'Aberto'
                      ? 'success'
                      : int.status === 'Em Execução'
                      ? 'warning'
                      : 'neutral';
                  return (
                    <tr key={int.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>{int.nome}</div>
                        <div className="text-xs text-slate-500">
                          {formatDateBR(int.dataInicio)} a {formatDateBR(int.dataFim)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {int.horasDisponibilizadas}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {int.horasUsadas}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {saldo}h
                      </td>
                      <td className="px-4 py-3">
                        <StatusText label={int.status} tone={tone} />
                      </td>
                    </tr>
                  );
                })}
                {state.intersticios.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Nenhum interstício cadastrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Missões Recentes</h2>
            <button
              type="button"
              onClick={() => onNavigate('missoes')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Ver missões
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Missão / Processo"
                    sortKey="titulo"
                    sortConfig={misSort}
                    onSort={requestMisSort}
                  />
                  <SortableTh
                    label="Solicitante"
                    sortKey="solicitante"
                    sortConfig={misSort}
                    onSort={requestMisSort}
                  />
                  <SortableTh
                    label="Pedido"
                    sortKey="dataPedido"
                    sortConfig={misSort}
                    onSort={requestMisSort}
                  />
                  <SortableTh
                    label="Status"
                    sortKey="status"
                    sortConfig={misSort}
                    onSort={requestMisSort}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedMissoes.slice(0, 5).map((m) => {
                  const tone =
                    m.status === 'Finalizada'
                      ? 'success'
                      : m.status === 'Em Andamento'
                      ? 'warning'
                      : 'neutral';
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>{m.titulo}</div>
                        {m.suite && (
                          <div className="text-xs font-mono text-slate-500">{m.suite}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{m.solicitante}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        {formatDateBR(m.dataPedido)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText label={m.status} tone={tone} />
                      </td>
                    </tr>
                  );
                })}
                {state.missoes.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-500">
                      Nenhuma missão registrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
