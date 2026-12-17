import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { CemanState } from '../hooks/useCemanData';
import { useTableSort } from '../lib/tableSort';
import { clampString, getTeamColorToken, normalizeTitleCase } from '../lib/utils';
import { TEAM_PALETTE } from '../types/ceman';
import { EmptyState, Modal, SectionHeader, SortableTh } from './ui/Primitives';

type AuxTab = 'equipes' | 'unidades' | 'profissoes' | 'cursos' | 'equipesTrabalho';

const TABS: { id: AuxTab; label: string }[] = [
  { id: 'equipes', label: 'Equipes (Servidores)' },
  { id: 'unidades', label: 'Unidades' },
  { id: 'profissoes', label: 'Profissões' },
  { id: 'cursos', label: 'Cursos (Egressos)' },
  { id: 'equipesTrabalho', label: 'Equipes de Trabalho' },
];

interface AuxiliaresViewProps {
  state: CemanState;
  onSave: (col: string, id: string | null, payload: Record<string, unknown>) => Promise<string | undefined>;
  onDelete: (col: string, id: string) => Promise<void>;
}

export function AuxiliaresView({ state, onSave, onDelete }: AuxiliaresViewProps) {
  const [activeTab, setActiveTab] = useState<AuxTab>('equipes');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Campos comuns / específicos
  const [nome, setNome] = useState('');
  const [campo2, setCampo2] = useState('');
  const [campo3, setCampo3] = useState('');
  const [cargaHoraria, setCargaHoraria] = useState('20');
  const [corEquipe, setCorEquipe] = useState<string>(TEAM_PALETTE[0].id);

  const openNew = () => {
    setEditingId(null);
    setNome('');
    setCampo2('');
    setCampo3('');
    setCargaHoraria('20');
    setCorEquipe(TEAM_PALETTE[state.equipesTrabalho.length % TEAM_PALETTE.length].id);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: Record<string, unknown>) => {
    setEditingId(String(item.id));
    setNome(String(item.nome || ''));
    if (activeTab === 'equipes') {
      setCampo2(String(item.sigla || ''));
      setCampo3(String(item.descricao || ''));
    } else if (activeTab === 'unidades') {
      setCampo2(String(item.sigla || ''));
      setCampo3(String(item.municipio || ''));
    } else if (activeTab === 'profissoes') {
      setCampo2(String(item.area || ''));
    } else if (activeTab === 'cursos') {
      setCargaHoraria(String(item.cargaHoraria ?? 0));
    } else if (activeTab === 'equipesTrabalho') {
      setCampo2(String(item.frente || ''));
      setCampo3(String(item.encarregadoPadrao || ''));
      setCorEquipe(String(item.cor || TEAM_PALETTE[0].id));
    }
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = clampString(normalizeTitleCase(nome), 120);
    if (!nomeLimpo) {
      setFormError('Informe o nome do registro.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      let payload: Record<string, unknown> = { nome: nomeLimpo };
      if (activeTab === 'equipes') {
        payload = {
          nome: clampString(normalizeTitleCase(nome), 80),
          sigla: clampString(campo2, 20).toUpperCase(),
          descricao: clampString(campo3, 300),
        };
      } else if (activeTab === 'unidades') {
        payload = {
          nome: clampString(normalizeTitleCase(nome), 120),
          sigla: clampString(campo2, 20).toUpperCase(),
          municipio: clampString(normalizeTitleCase(campo3), 80),
        };
      } else if (activeTab === 'profissoes') {
        payload = {
          nome: clampString(normalizeTitleCase(nome), 100),
          area: clampString(normalizeTitleCase(campo2), 80),
        };
      } else if (activeTab === 'cursos') {
        payload = {
          nome: clampString(normalizeTitleCase(nome), 120),
          cargaHoraria: Math.max(0, Number(cargaHoraria) || 0),
        };
      } else if (activeTab === 'equipesTrabalho') {
        payload = {
          nome: clampString(normalizeTitleCase(nome), 100),
          frente: clampString(normalizeTitleCase(campo2), 120),
          encarregadoPadrao: clampString(normalizeTitleCase(campo3), 140),
          cor: corEquipe || TEAM_PALETTE[0].id,
        };
      }
      await onSave(activeTab, editingId, payload);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSaving(false);
    }
  };

  const currentList = state[activeTab] as unknown as Array<Record<string, unknown> & { id: string }>;

  const {
    sortedItems: sortedList,
    sortConfig,
    requestSort,
  } = useTableSort(
    currentList,
    {
      nome: (rec) => String(rec.nome || ''),
      col2: (rec) =>
        activeTab === 'cursos'
          ? Number(rec.cargaHoraria || 0)
          : activeTab === 'profissoes'
          ? String(rec.area || '')
          : activeTab === 'equipesTrabalho'
          ? String(rec.frente || '')
          : String(rec.sigla || ''),
      col3: (rec) =>
        activeTab === 'equipes'
          ? String(rec.descricao || '')
          : activeTab === 'unidades'
          ? String(rec.municipio || '')
          : activeTab === 'equipesTrabalho'
          ? String(rec.encarregadoPadrao || '')
          : '',
    },
    { key: 'nome', direction: 'asc' }
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Tabelas Auxiliares (Chaves Estrangeiras)"
        subtitle="Cadastros de referência vinculados aos servidores, terceirizados, egressos e calendário de missões."
        action={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Registro</span>
          </button>
        }
      />

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {currentList.length === 0 ? (
        <EmptyState
          title="Nenhum registro cadastrado"
          description="Adicione itens nesta tabela auxiliar para selecioná-los nos cadastros principais."
          actionLabel="Adicionar Primeiro Item"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <SortableTh
                    label="Nome"
                    sortKey="nome"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={
                      activeTab === 'cursos'
                        ? 'Carga Horária'
                        : activeTab === 'profissoes'
                        ? 'Área'
                        : activeTab === 'equipesTrabalho'
                        ? 'Frente de Serviço'
                        : 'Sigla'
                    }
                    sortKey="col2"
                    sortConfig={sortConfig}
                    onSort={requestSort}
                  />
                  {(activeTab === 'equipes' ||
                    activeTab === 'unidades' ||
                    activeTab === 'equipesTrabalho') && (
                    <SortableTh
                      label={
                        activeTab === 'equipes'
                          ? 'Descrição'
                          : activeTab === 'unidades'
                          ? 'Município'
                          : 'Encarregado Padrão / Cor'
                      }
                      sortKey="col3"
                      sortConfig={sortConfig}
                      onSort={requestSort}
                    />
                  )}
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedList.map((rec, idx) => {
                  const colorToken = getTeamColorToken(
                    rec.cor ? String(rec.cor) : undefined,
                    idx
                  );
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2">
                          {activeTab === 'equipesTrabalho' && (
                            <span
                              className={`w-3 h-3 rounded-full shrink-0 ${colorToken.dot}`}
                              title={colorToken.label}
                            />
                          )}
                          <span>{String(rec.nome)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-mono text-xs tabular-nums">
                        {activeTab === 'cursos'
                          ? `${rec.cargaHoraria}h`
                          : activeTab === 'profissoes'
                          ? String(rec.area || '—')
                          : activeTab === 'equipesTrabalho'
                          ? String(rec.frente || '—')
                          : String(rec.sigla || '—')}
                      </td>
                      {(activeTab === 'equipes' ||
                        activeTab === 'unidades' ||
                        activeTab === 'equipesTrabalho') && (
                        <td className="px-4 py-3 text-slate-600">
                          {activeTab === 'equipes' ? (
                            String(rec.descricao || '—')
                          ) : activeTab === 'unidades' ? (
                            String(rec.municipio || '—')
                          ) : (
                            <div className="flex items-center gap-2">
                              <span>{String(rec.encarregadoPadrao || '—')}</span>
                              <span className="text-xs text-slate-400">· {colorToken.label}</span>
                            </div>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-md"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(activeTab, rec.id)}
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

      <Modal
        open={modalOpen}
        title={editingId ? 'Editar Registro Auxiliar' : 'Novo Registro Auxiliar'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nome *</label>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onBlur={() => setNome((v) => normalizeTitleCase(v))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {activeTab === 'cursos' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Carga Horária (horas)
              </label>
              <input
                type="number"
                min={0}
                value={cargaHoraria}
                onChange={(e) => setCargaHoraria(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {activeTab === 'profissoes'
                  ? 'Área de Atuação'
                  : activeTab === 'equipesTrabalho'
                  ? 'Frente de Serviço'
                  : 'Sigla'}
              </label>
              <input
                type="text"
                value={campo2}
                onChange={(e) => setCampo2(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          {(activeTab === 'equipes' ||
            activeTab === 'unidades' ||
            activeTab === 'equipesTrabalho') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {activeTab === 'equipes'
                  ? 'Descrição'
                  : activeTab === 'unidades'
                  ? 'Município'
                  : 'Encarregado Padrão'}
              </label>
              <input
                type="text"
                value={campo3}
                onChange={(e) => setCampo3(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          {activeTab === 'equipesTrabalho' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Cor no Calendário de Missões
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TEAM_PALETTE.map((c) => {
                  const selected = corEquipe === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCorEquipe(c.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        selected
                          ? `${c.bg} ${c.border} ${c.text} ring-2 ring-emerald-600`
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-3 h-3 rounded-full shrink-0 ${c.dot}`} />
                      <span className="truncate">{c.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
