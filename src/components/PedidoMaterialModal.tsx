import React, { useMemo, useState } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { CemanState } from '../hooks/useCemanData';
import { getDisponiveis, todayIso } from '../lib/utils';
import { Material, TipoMovimentacaoEstoque } from '../types/ceman';
import { Modal } from './ui/Primitives';

interface PedidoMaterialModalProps {
  open: boolean;
  onClose: () => void;
  state?: CemanState;
  materiaisOverride?: Material[];
  responsavelPadrao?: string;
  missaoId?: string;
  missaoTitulo?: string;
  onConfirmPedido: (params: {
    material: Material;
    tipoMovimentacao: TipoMovimentacaoEstoque;
    quantidade: number;
    motivo: string;
    missaoId?: string;
    responsavelNome: string;
    dataMovimentacao: string;
  }) => Promise<void>;
  onMaterialVinculado?: (item: {
    materialId: string;
    tombo: string;
    nomeAbreviado: string;
    quantidade: number;
  }) => void;
}

export function PedidoMaterialModal({
  open,
  onClose,
  state,
  materiaisOverride,
  responsavelPadrao,
  missaoId,
  missaoTitulo,
  onConfirmPedido,
  onMaterialVinculado,
}: PedidoMaterialModalProps) {
  const { user, profile } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [tipoSaida, setTipoSaida] = useState<'saida_emprestimo' | 'saida_permanente'>(
    'saida_emprestimo'
  );
  const [quantidade, setQuantidade] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sourceMateriais = useMemo(
    () => materiaisOverride ?? state?.materiais ?? [],
    [materiaisOverride, state?.materiais]
  );

  const materiaisDisponiveis = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceMateriais.filter((m) => {
      const disp = getDisponiveis(m);
      const qOk =
        !q ||
        m.nomeAbreviado.toLowerCase().includes(q) ||
        (m.tombo || '').toLowerCase().includes(q);
      return disp > 0 && qOk;
    });
  }, [sourceMateriais, search]);

  const selectedMat = useMemo(
    () => sourceMateriais.find((m) => m.id === selectedId) || null,
    [sourceMateriais, selectedId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMat) {
      setError('Selecione um item disponível no estoque.');
      return;
    }
    const qtd = selectedMat.categoria === 'controlado' ? 1 : Math.max(1, Math.floor(Number(quantidade) || 1));
    const motivoFinal =
      motivo.trim() ||
      (missaoTitulo ? `Requisição para missão: ${missaoTitulo}` : 'Requisição operacional de material');

    setSaving(true);
    setError('');
    try {
      await onConfirmPedido({
        material: selectedMat,
        tipoMovimentacao: tipoSaida,
        quantidade: qtd,
        motivo: motivoFinal,
        missaoId,
        responsavelNome:
          responsavelPadrao || profile?.displayName || user?.displayName || 'Encarregado',
        dataMovimentacao: todayIso(),
      });
      if (onMaterialVinculado) {
        onMaterialVinculado({
          materialId: selectedMat.id,
          tombo: selectedMat.tombo || '',
          nomeAbreviado: selectedMat.nomeAbreviado,
          quantidade: qtd,
        });
      }
      setSelectedId('');
      setQuantidade('1');
      setMotivo('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar material.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Pedido de Material — Acesso Direto ao Almoxarifado"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {missaoTitulo && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            Missão vinculada: <span className="font-semibold">{missaoTitulo}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {error}
          </div>
        )}

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filtrar itens disponíveis no estoque..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
          {materiaisDisponiveis.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Nenhum item com saldo disponível encontrado.
            </div>
          ) : (
            materiaisDisponiveis.map((mat) => {
              const disp = getDisponiveis(mat);
              const selected = mat.id === selectedId;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(mat.id);
                    if (mat.categoria === 'controlado') setQuantidade('1');
                  }}
                  className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                    selected ? 'bg-emerald-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {mat.nomeAbreviado}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {mat.tombo ? `${mat.tombo} · ` : ''}
                      {mat.categoria.toUpperCase()}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-semibold text-emerald-700 shrink-0 tabular-nums">
                    {disp} disp.
                  </div>
                </button>
              );
            })
          )}
        </div>

        {selectedMat && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo de Retirada *
              </label>
              <select
                value={tipoSaida}
                onChange={(e) =>
                  setTipoSaida(e.target.value as 'saida_emprestimo' | 'saida_permanente')
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="saida_emprestimo">Empréstimo (Uso na Missão)</option>
                <option value="saida_permanente">Saída Permanente (Consumo / Baixa)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantidade (máx. {getDisponiveis(selectedMat)}) *
              </label>
              <input
                type="number"
                min={1}
                max={getDisponiveis(selectedMat)}
                disabled={selectedMat.categoria === 'controlado'}
                value={selectedMat.categoria === 'controlado' ? '1' : quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Motivação do Pedido *
          </label>
          <input
            type="text"
            required
            minLength={3}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ex.: Retirada para frente de capina no setor norte"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !selectedMat}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60"
          >
            <PackageCheck className="w-4 h-4" />
            <span>{saving ? 'Processando...' : 'Solicitar e Baixar Estoque'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
