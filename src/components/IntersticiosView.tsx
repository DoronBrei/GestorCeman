import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import {
  buildInscricaoAbonoLink,
  clampString,
  formatDateBR,
  normalizeTitleCase,
  todayIso,
} from '../lib/utils';
import {
  Intersticio,
  STATUS_INTERSTICIO,
  StatusIntersticio,
} from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh, StatusText } from './ui/Primitives';

interface IntersticiosViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
  onAbrirInscricaoPublica: (intersticioId?: string) => void;
  onAbrirAbonos?: (intersticioId: string) => void;
}

export function IntersticiosView({
  state,
  onSave,
  onDelete,
  onAbrirInscricaoPublica,
  onAbrirAbonos,
}: IntersticiosViewProps) {
  const [linkBanner, setLinkBanner] = useState<{
    intersticioId: string;
    intersticioNome: string;
    url: string;
    copied: boolean;
  } | null>(null);

  const [intModalOpen, setIntModalOpen] = useState(false);
  const [editingInt, setEditingInt] = useState<Intersticio | null>(null);
  const [intSaving, setIntSaving] = useState(false);
  const [intError, setIntError] = useState('');

  const [nomeInt, setNomeInt] = useState('');
  const [dataInicio, setDataInicio] = useState(todayIso());
  const [dataFim, setDataFim] = useState(todayIso());
  const [horasDisp, setHorasDisp] = useState('240');
  const [statusInt, setStatusInt] = useState<StatusIntersticio>('Aberto');
  const [obsInt, setObsInt] = useState('');

  const metricsPorIntersticio = useMemo(() => {
    const map = new Map<
      string,
      { totalVagas: number; horasAlocadasVagas: number; confirmadas: number; inscritas: number }
    >();
    for (const v of state.vagasAbono) {
      const curr = map.get(v.intersticioId) || {
        totalVagas: 0,
        horasAlocadasVagas: 0,
        confirmadas: 0,
        inscritas: 0,
      };
      curr.totalVagas += v.quantidadeVagas;
      curr.horasAlocadasVagas += v.horasPorVaga * v.quantidadeVagas;
      map.set(v.intersticioId, curr);
    }
    for (const i of state.inscricoes) {
      const curr = map.get(i.intersticioId) || {
        totalVagas: 0,
        horasAlocadasVagas: 0,
        confirmadas: 0,
        inscritas: 0,
      };
      if (i.status === 'Confirmado') curr.confirmadas += 1;
      if (i.status === 'Inscrito') curr.inscritas += 1;
      map.set(i.intersticioId, curr);
    }
    return map;
  }, [state.vagasAbono, state.inscricoes]);

  const totaisGerais = useMemo(() => {
    let disponibilizadas = 0;
    let alocadas = 0;
    let vagasTotais = 0;
    for (const item of state.intersticios) {
      const metric = metricsPorIntersticio.get(item.id);
      const usadas = Math.max(item.horasUsadas || 0, metric?.horasAlocadasVagas || 0);
      disponibilizadas += item.horasDisponibilizadas;
      alocadas += usadas;
      vagasTotais += metric?.totalVagas || 0;
    }
    return {
      disponibilizadas,
      alocadas,
      saldo: Math.max(0, disponibilizadas - alocadas),
      vagasTotais,
    };
  }, [state.intersticios, metricsPorIntersticio]);

  useEffect(() => {
    if (linkBanner?.copied) {
      const t = setTimeout(() => {
        setLinkBanner((prev) => (prev ? { ...prev, copied: false } : null));
      }, 3000);
      return () => clearTimeout(t);
    }
  }, [linkBanner?.copied]);

  const intAccessors = useMemo(
    () => ({
      nome: (i: Intersticio) => i.nome,
      dataInicio: (i: Intersticio) => i.dataInicio,
      horasDisponibilizadas: (i: Intersticio) => i.horasDisponibilizadas,
      horasUsadas: (i: Intersticio) =>
        Math.max(i.horasUsadas || 0, metricsPorIntersticio.get(i.id)?.horasAlocadasVagas || 0),
      saldo: (i: Intersticio) => {
        const aloc = Math.max(
          i.horasUsadas || 0,
          metricsPorIntersticio.get(i.id)?.horasAlocadasVagas || 0
        );
        return Math.max(0, i.horasDisponibilizadas - aloc);
      },
      vagas: (i: Intersticio) => metricsPorIntersticio.get(i.id)?.totalVagas || 0,
      status: (i: Intersticio) => i.status,
    }),
    [metricsPorIntersticio]
  );

  const {
    sortedItems: sortedIntersticios,
    sortConfig: intSort,
    requestSort: requestIntSort,
  } = useTableSort(state.intersticios, intAccessors, { key: 'dataInicio', direction: 'desc' });

  const openNewIntersticio = () => {
    setEditingInt(null);
    setNomeInt('');
    setDataInicio(todayIso());
    setDataFim(todayIso());
    setHorasDisp('240');
    setStatusInt('Aberto');
    setObsInt('');
    setIntError('');
    setIntModalOpen(true);
  };

  const openEditIntersticio = (item: Intersticio) => {
    setEditingInt(item);
    setNomeInt(item.nome);
    setDataInicio(item.dataInicio);
    setDataFim(item.dataFim);
    setHorasDisp(String(item.horasDisponibilizadas));
    setStatusInt(item.status);
    setObsInt(item.obs || '');
    setIntError('');
    setIntModalOpen(true);
  };

  const handleSaveIntersticio = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntSaving(true);
    setIntError('');
    try {
      const horasDisponibilizadas = Math.max(0, Number(horasDisp) || 0);
      if (editingInt && horasDisponibilizadas < (editingInt.horasUsadas || 0)) {
        setIntError(
          `As horas disponibilizadas não podem ser inferiores às horas já consumidas pelas vagas (${editingInt.horasUsadas}h).`
        );
        setIntSaving(false);
        return;
      }
      await onSave('intersticios', editingInt?.id || null, {
        nome: clampString(normalizeTitleCase(nomeInt), 120),
        dataInicio,
        dataFim,
        horasDisponibilizadas,
        horasUsadas: editingInt ? editingInt.horasUsadas : 0,
        status: statusInt,
        obs: clampString(obsInt, 500),
      });
      setIntModalOpen(false);
    } catch (err) {
      setIntError(err instanceof Error ? err.message : 'Erro ao salvar interstício.');
    } finally {
      setIntSaving(false);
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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Gestão de Interstícios"
        subtitle="Definição dos períodos de cronograma, teto de horas disponibilizadas, saldo e link de inscrição."
        action={
          <button
            type="button"
            onClick={openNewIntersticio}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Interstício</span>
          </button>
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

      {state.intersticios.length === 0 ? (
        <EmptyState
          title="Nenhum interstício cadastrado"
          description="Crie o primeiro interstício do cronograma para controlar o saldo de horas e liberar a oferta de vagas no módulo Abonos."
          actionLabel="Criar Interstício"
          onAction={openNewIntersticio}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Interstícios Cadastrados</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {state.intersticios.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Horas Disponibilizadas</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {totaisGerais.disponibilizadas}h
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Horas Alocadas / Saldo</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {totaisGerais.alocadas}h{' '}
                <span className="text-sm font-normal text-slate-500">
                  (Saldo: {totaisGerais.saldo}h)
                </span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Total de Vagas Criadas</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {totaisGerais.vagasTotais}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Interstícios Cadastrados ({state.intersticios.length})
              </h2>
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
                      label="Período"
                      sortKey="dataInicio"
                      sortConfig={intSort}
                      onSort={requestIntSort}
                    />
                    <SortableTh
                      label="Disponibilizada"
                      sortKey="horasDisponibilizadas"
                      sortConfig={intSort}
                      onSort={requestIntSort}
                      align="right"
                    />
                    <SortableTh
                      label="Alocada"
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
                      label="Vagas Criadas"
                      sortKey="vagas"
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
                    <th className="px-4 py-3 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedIntersticios.map((item) => {
                    const metric = metricsPorIntersticio.get(item.id);
                    const totalVagasItem = metric?.totalVagas || 0;
                    const alocadasItem = Math.max(
                      item.horasUsadas || 0,
                      metric?.horasAlocadasVagas || 0
                    );
                    const saldo = Math.max(0, item.horasDisponibilizadas - alocadasItem);
                    const tone =
                      item.status === 'Aberto'
                        ? 'success'
                        : item.status === 'Em Execução'
                        ? 'warning'
                        : 'neutral';
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.nome}</div>
                          {item.obs && <div className="text-xs text-slate-500 mt-0.5">{item.obs}</div>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateBR(item.dataInicio)} — {formatDateBR(item.dataFim)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {item.horasDisponibilizadas}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-amber-700 tabular-nums">
                          {alocadasItem}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {saldo}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {totalVagasItem}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText label={item.status} tone={tone} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {onAbrirAbonos && (
                              <button
                                type="button"
                                onClick={() => onAbrirAbonos(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-md whitespace-nowrap"
                                title="Gerenciar vagas e inscritos em Abonos"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Abonos</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopiarLinkInscricao(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                              title="Copiar / abrir link público de inscrição para servidores"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Link</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditIntersticio(item)}
                              className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete('intersticios', item.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-700 rounded-md"
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal Interstício (sem Vagas Totais) */}
      <Modal
        open={intModalOpen}
        title={editingInt ? 'Editar Interstício' : 'Novo Interstício de Abono'}
        onClose={() => setIntModalOpen(false)}
      >
        <form onSubmit={handleSaveIntersticio} className="space-y-4">
          {intError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {intError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nome / Identificação do Interstício *
            </label>
            <input
              type="text"
              required
              value={nomeInt}
              onChange={(e) => setNomeInt(e.target.value)}
              onBlur={() => setNomeInt((v) => normalizeTitleCase(v))}
              placeholder="Ex.: 2º Interstício Dezembro/2026"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Data Início *</label>
              <input
                type="date"
                required
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Data Fim *</label>
              <input
                type="date"
                required
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horas Disponibilizadas *
              </label>
              <input
                type="number"
                min={0}
                required
                value={horasDisp}
                onChange={(e) => setHorasDisp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-xs text-slate-500 mt-1">
                O saldo é consumido automaticamente conforme a carga das vagas criadas em Abonos.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={statusInt}
                onChange={(e) => setStatusInt(e.target.value as StatusIntersticio)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {STATUS_INTERSTICIO.map((st) => (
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
              value={obsInt}
              onChange={(e) => setObsInt(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIntModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={intSaving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
            >
              {intSaving ? 'Salvando...' : 'Salvar Interstício'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
