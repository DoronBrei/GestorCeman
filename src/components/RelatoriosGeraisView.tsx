import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { exportToCsv, formatDateBR, getDisponiveis } from '../lib/utils';
import { SectionHeader, SortableTh, StatusText } from './ui/Primitives';

type ReportTab = 'abonos' | 'missoes' | 'almoxarifado' | 'efetivo';

interface RelatoriosGeraisViewProps {
  state: CemanState;
}

export function RelatoriosGeraisView({ state }: RelatoriosGeraisViewProps) {
  const [tab, setTab] = useState<ReportTab>('abonos');
  const [intersticioFiltro, setIntersticioFiltro] = useState('todos');

  const equipeMap = useMemo(
    () => new Map(state.equipes.map((e) => [e.id, e.nome])),
    [state.equipes]
  );
  const unidadeMap = useMemo(
    () => new Map(state.unidades.map((u) => [u.id, u.nome])),
    [state.unidades]
  );
  const eqTrabMap = useMemo(
    () => new Map(state.equipesTrabalho.map((et) => [et.id, et.nome])),
    [state.equipesTrabalho]
  );
  const intMap = useMemo(
    () => new Map(state.intersticios.map((i) => [i.id, i.nome])),
    [state.intersticios]
  );

  const inscricoesFiltradas = useMemo(() => {
    if (intersticioFiltro === 'todos') return state.inscricoes;
    return state.inscricoes.filter((i) => i.intersticioId === intersticioFiltro);
  }, [state.inscricoes, intersticioFiltro]);

  const vagasCriadasMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of state.vagasAbono) {
      map.set(v.intersticioId, (map.get(v.intersticioId) || 0) + (v.quantidadeVagas || 1));
    }
    return map;
  }, [state.vagasAbono]);

  const intAccessors = useMemo(
    () => ({
      nome: (i: typeof state.intersticios[number]) => i.nome,
      disponibilizada: (i: typeof state.intersticios[number]) => i.horasDisponibilizadas,
      usada: (i: typeof state.intersticios[number]) => i.horasUsadas,
      saldo: (i: typeof state.intersticios[number]) =>
        Math.max(0, i.horasDisponibilizadas - i.horasUsadas),
      vagas: (i: typeof state.intersticios[number]) => vagasCriadasMap.get(i.id) || 0,
      status: (i: typeof state.intersticios[number]) => i.status,
    }),
    [vagasCriadasMap]
  );
  const intSort = useTableSort(state.intersticios, intAccessors);

  const inscAccessors = useMemo(
    () => ({
      intersticio: (insc: typeof state.inscricoes[number]) =>
        intMap.get(insc.intersticioId) || insc.intersticioId,
      servidor: (insc: typeof state.inscricoes[number]) =>
        `${insc.servidorNome} (${insc.servidorQra})`,
      dataTurno: (insc: typeof state.inscricoes[number]) => insc.dataTurno,
      horas: (insc: typeof state.inscricoes[number]) => insc.horasSolicitadas,
      atividade: (insc: typeof state.inscricoes[number]) => insc.atividadeMissao || '',
      status: (insc: typeof state.inscricoes[number]) => insc.status,
    }),
    [intMap]
  );
  const inscSort = useTableSort(inscricoesFiltradas, inscAccessors);

  const missaoAccessors = useMemo(
    () => ({
      titulo: (m: typeof state.missoes[number]) => m.titulo,
      solicitante: (m: typeof state.missoes[number]) => m.solicitante,
      suite: (m: typeof state.missoes[number]) => m.suite || '',
      dataPedido: (m: typeof state.missoes[number]) => m.dataPedido,
      status: (m: typeof state.missoes[number]) => m.status,
    }),
    []
  );
  const missaoSort = useTableSort(state.missoes, missaoAccessors);

  const matAccessors = useMemo(
    () => ({
      tombo: (m: typeof state.materiais[number]) => m.tombo || m.categoria.toUpperCase(),
      nomeAbreviado: (m: typeof state.materiais[number]) => m.nomeAbreviado,
      estoqueTotal: (m: typeof state.materiais[number]) => m.estoqueTotal,
      qtdEmUso: (m: typeof state.materiais[number]) => m.qtdEmUso,
      qtdDanificados: (m: typeof state.materiais[number]) => m.qtdDanificados,
      disponiveis: (m: typeof state.materiais[number]) => getDisponiveis(m),
    }),
    []
  );
  const matSort = useTableSort(state.materiais, matAccessors);

  const srvAccessors = useMemo(
    () => ({
      matriculaQra: (s: typeof state.servidores[number]) => `${s.matricula} ${s.qra}`,
      nome: (s: typeof state.servidores[number]) => s.nome,
      equipe: (s: typeof state.servidores[number]) => equipeMap.get(s.equipeId) || '',
      situacao: (s: typeof state.servidores[number]) => s.situacao,
    }),
    [equipeMap]
  );
  const srvSort = useTableSort(state.servidores, srvAccessors);

  const egAccessors = useMemo(
    () => ({
      nome: (e: typeof state.egressos[number]) => e.nome,
      cpf: (e: typeof state.egressos[number]) => e.cpf,
      regime: (e: typeof state.egressos[number]) => e.regime,
      equipe: (e: typeof state.egressos[number]) => eqTrabMap.get(e.equipeTrabalhoId || '') || '',
    }),
    [eqTrabMap]
  );
  const egSort = useTableSort(state.egressos, egAccessors);

  const handleExportCsv = () => {
    if (tab === 'abonos') {
      exportToCsv(
        'relatorio_abonos_ceman.csv',
        ['Interstício', 'Servidor', 'QRA', 'Data Turno', 'Horas', 'Atividade', 'Status'],
        inscricoesFiltradas.map((i) => [
          intMap.get(i.intersticioId) || i.intersticioId,
          i.servidorNome,
          i.servidorQra,
          formatDateBR(i.dataTurno),
          i.horasSolicitadas,
          i.atividadeMissao || '',
          i.status,
        ])
      );
    } else if (tab === 'missoes') {
      exportToCsv(
        'relatorio_missoes_ceman.csv',
        ['Título', 'Status', 'Solicitante', 'Data Pedido', 'Responsável', 'Suite', 'Início', 'Fim'],
        state.missoes.map((m) => [
          m.titulo,
          m.status,
          m.solicitante,
          formatDateBR(m.dataPedido),
          m.responsavelPedido,
          m.suite || '',
          m.inicioExecucao || '',
          m.fimExecucao || '',
        ])
      );
    } else if (tab === 'almoxarifado') {
      exportToCsv(
        'relatorio_almoxarifado_ceman.csv',
        ['Tombo', 'Categoria', 'Nome Abreviado', 'Total', 'Em Uso', 'Danificados', 'Disponíveis', 'Condição'],
        state.materiais.map((m) => [
          m.tombo || '',
          m.categoria,
          m.nomeAbreviado,
          m.estoqueTotal,
          m.qtdEmUso,
          m.qtdDanificados,
          getDisponiveis(m),
          m.condicao,
        ])
      );
    } else {
      exportToCsv(
        'relatorio_efetivo_ceman.csv',
        ['Tipo', 'Documento/Matrícula', 'Nome', 'Vínculo / Equipe', 'Situação / Regime'],
        [
          ...state.servidores.map((s) => [
            'Servidor',
            s.matricula,
            s.nome,
            `${equipeMap.get(s.equipeId) || ''} / ${unidadeMap.get(s.unidadeId) || ''}`,
            s.situacao,
          ]),
          ...state.terceirizados.map((t) => ['Terceirizado', t.cpf, t.nome, t.funcao, 'Ativo']),
          ...state.egressos.map((e) => [
            'Egresso',
            e.cpf,
            e.nome,
            eqTrabMap.get(e.equipeTrabalhoId || '') || 'Sem equipe',
            e.regime,
          ]),
        ]
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <SectionHeader
          title="Relatórios Gerenciais"
          subtitle="Consolidação de horas de abono, missões, posição de estoque e efetivo operacional para exportação e impressão."
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Exportar CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir</span>
              </button>
            </div>
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('abonos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'abonos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Abonos e Interstícios
          </button>
          <button
            type="button"
            onClick={() => setTab('missoes')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'missoes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Missões e Serviços
          </button>
          <button
            type="button"
            onClick={() => setTab('almoxarifado')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'almoxarifado' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Almoxarifado e Movimentações
          </button>
          <button
            type="button"
            onClick={() => setTab('efetivo')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'efetivo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Efetivo e Egressos
          </button>
        </div>

        {tab === 'abonos' && (
          <select
            value={intersticioFiltro}
            onChange={(e) => setIntersticioFiltro(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="todos">Todos os Interstícios</option>
            {state.intersticios.map((int) => (
              <option key={int.id} value={int.id}>
                {int.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'abonos' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Quadro de Horas por Interstício
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Interstício"
                      sortKey="nome"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                    />
                    <SortableTh
                      label="Disponibilizada"
                      sortKey="disponibilizada"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Usada"
                      sortKey="usada"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Saldo"
                      sortKey="saldo"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Vagas Criadas"
                      sortKey="vagas"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Status"
                      sortKey="status"
                      sortConfig={intSort.sortConfig}
                      onSort={intSort.toggleSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {intSort.sortedItems.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{i.nome}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {i.horasDisponibilizadas}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{i.horasUsadas}h</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {Math.max(0, i.horasDisponibilizadas - i.horasUsadas)}h
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {vagasCriadasMap.get(i.id) || 0}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText
                          label={i.status}
                          tone={i.status === 'Aberto' ? 'success' : i.status === 'Em Execução' ? 'warning' : 'neutral'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Inscrições de Abono ({inscricoesFiltradas.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Interstício"
                      sortKey="intersticio"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                    />
                    <SortableTh
                      label="Servidor / QRA"
                      sortKey="servidor"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                    />
                    <SortableTh
                      label="Turno"
                      sortKey="dataTurno"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                    />
                    <SortableTh
                      label="Horas"
                      sortKey="horas"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                      align="right"
                    />
                    <SortableTh
                      label="Atividade"
                      sortKey="atividade"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                    />
                    <SortableTh
                      label="Status"
                      sortKey="status"
                      sortConfig={inscSort.sortConfig}
                      onSort={inscSort.toggleSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inscSort.sortedItems.map((insc) => (
                    <tr key={insc.id}>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {intMap.get(insc.intersticioId) || insc.intersticioId}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {insc.servidorNome} ({insc.servidorQra})
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {formatDateBR(insc.dataTurno)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {insc.horasSolicitadas}h
                      </td>
                      <td className="px-4 py-3 text-slate-600">{insc.atividadeMissao || '—'}</td>
                      <td className="px-4 py-3">{insc.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'missoes' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Consolidado de Missões ({state.missoes.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Missão"
                    sortKey="titulo"
                    sortConfig={missaoSort.sortConfig}
                    onSort={missaoSort.toggleSort}
                  />
                  <SortableTh
                    label="Solicitante"
                    sortKey="solicitante"
                    sortConfig={missaoSort.sortConfig}
                    onSort={missaoSort.toggleSort}
                  />
                  <SortableTh
                    label="Suite"
                    sortKey="suite"
                    sortConfig={missaoSort.sortConfig}
                    onSort={missaoSort.toggleSort}
                  />
                  <SortableTh
                    label="Pedido"
                    sortKey="dataPedido"
                    sortConfig={missaoSort.sortConfig}
                    onSort={missaoSort.toggleSort}
                  />
                  <SortableTh
                    label="Status"
                    sortKey="status"
                    sortConfig={missaoSort.sortConfig}
                    onSort={missaoSort.toggleSort}
                  />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {missaoSort.sortedItems.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.titulo}</td>
                    <td className="px-4 py-3 text-slate-600">{m.solicitante}</td>
                    <td className="px-4 py-3 font-mono text-xs">{m.suite || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {formatDateBR(m.dataPedido)}
                    </td>
                    <td className="px-4 py-3">{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'almoxarifado' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
            Inventário Consolidado ({state.materiais.length} itens)
          </div>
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
                    label="Material"
                    sortKey="nomeAbreviado"
                    sortConfig={matSort.sortConfig}
                    onSort={matSort.toggleSort}
                  />
                  <SortableTh
                    label="Total"
                    sortKey="estoqueTotal"
                    sortConfig={matSort.sortConfig}
                    onSort={matSort.toggleSort}
                    align="right"
                  />
                  <SortableTh
                    label="Em Uso"
                    sortKey="qtdEmUso"
                    sortConfig={matSort.sortConfig}
                    onSort={matSort.toggleSort}
                    align="right"
                  />
                  <SortableTh
                    label="Danificados"
                    sortKey="qtdDanificados"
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matSort.sortedItems.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono text-xs">
                      {m.tombo || m.categoria.toUpperCase()}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.nomeAbreviado}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.estoqueTotal}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.qtdEmUso}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {m.qtdDanificados}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      {getDisponiveis(m)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'efetivo' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Servidores ({state.servidores.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Matrícula / QRA"
                      sortKey="matriculaQra"
                      sortConfig={srvSort.sortConfig}
                      onSort={srvSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Nome"
                      sortKey="nome"
                      sortConfig={srvSort.sortConfig}
                      onSort={srvSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Equipe"
                      sortKey="equipe"
                      sortConfig={srvSort.sortConfig}
                      onSort={srvSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Situação"
                      sortKey="situacao"
                      sortConfig={srvSort.sortConfig}
                      onSort={srvSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {srvSort.sortedItems.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 font-mono">
                        {s.matricula} · {s.qra}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{s.nome}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {equipeMap.get(s.equipeId) || '—'}
                      </td>
                      <td className="px-4 py-2.5">{s.situacao}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Egressos ({state.egressos.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <SortableTh
                      label="Nome"
                      sortKey="nome"
                      sortConfig={egSort.sortConfig}
                      onSort={egSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="CPF"
                      sortKey="cpf"
                      sortConfig={egSort.sortConfig}
                      onSort={egSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Regime"
                      sortKey="regime"
                      sortConfig={egSort.sortConfig}
                      onSort={egSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                    <SortableTh
                      label="Equipe"
                      sortKey="equipe"
                      sortConfig={egSort.sortConfig}
                      onSort={egSort.toggleSort}
                      className="px-4 py-2.5"
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {egSort.sortedItems.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{e.nome}</td>
                      <td className="px-4 py-2.5 font-mono tabular-nums">{e.cpf}</td>
                      <td className="px-4 py-2.5">{e.regime}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {eqTrabMap.get(e.equipeTrabalhoId || '') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
