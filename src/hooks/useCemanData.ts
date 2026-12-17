import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildCampoDraftDocId,
  buildValidacaoDocId,
  clampString,
  formatShortTeamName,
  generateId,
  hashCpfDigits,
  maskCpf,
  normalizeCpfDigits,
  normalizeMatriculaCode,
  resolveEquipeDoDia,
} from '../lib/utils';
import {
  ConferenciaMaterialItem,
  Curso,
  Egresso,
  EgressoCampo,
  Equipe,
  EquipeTrabalho,
  FIELD_LIMITS,
  FrequenciaEgressoItem,
  FrequenciaEgressos,
  FrequenciaTerceirizadoItem,
  FrequenciaTerceirizados,
  InscricaoAbono,
  Intersticio,
  Material,
  Missao,
  MovimentacaoEstoque,
  Profissao,
  RelatorioComponente,
  RelatorioFoto,
  RelatorioMissao,
  Servidor,
  Terceirizado,
  TipoMovimentacaoEstoque,
  TipoPessoaOperacional,
  Unidade,
  VagaAbono,
  ValidacaoCampo,
} from '../types/ceman';

export interface CemanState {
  equipes: Equipe[];
  unidades: Unidade[];
  profissoes: Profissao[];
  cursos: Curso[];
  equipesTrabalho: EquipeTrabalho[];
  servidores: Servidor[];
  terceirizados: Terceirizado[];
  egressos: Egresso[];
  materiais: Material[];
  movimentacoes: MovimentacaoEstoque[];
  missoes: Missao[];
  intersticios: Intersticio[];
  vagasAbono: VagaAbono[];
  inscricoes: InscricaoAbono[];
  frequencias: FrequenciaEgressos[];
  frequenciasTerceirizados: FrequenciaTerceirizados[];
  relatoriosMissao: RelatorioMissao[];
}

const EMPTY_STATE: CemanState = {
  equipes: [],
  unidades: [],
  profissoes: [],
  cursos: [],
  equipesTrabalho: [],
  servidores: [],
  terceirizados: [],
  egressos: [],
  materiais: [],
  movimentacoes: [],
  missoes: [],
  intersticios: [],
  vagasAbono: [],
  inscricoes: [],
  frequencias: [],
  frequenciasTerceirizados: [],
  relatoriosMissao: [],
};

export function useCemanData() {
  const { user, isAdmin, isAuthorized, authReady } = useAuth();
  const [data, setData] = useState<CemanState>(EMPTY_STATE);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const canReadAll = isAdmin || isAuthorized;

  const fetchCollection = useCallback(
    async <T extends { id: string }>(colName: string, maxItems = 200): Promise<T[]> => {
      if (!user) return [];
      try {
        const colRef = collection(db, colName);
        const q = canReadAll
          ? query(colRef, limit(maxItems))
          : query(colRef, where('createdBy', '==', user.uid), limit(maxItems));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    },
    [user, canReadAll]
  );

  const reloadAll = useCallback(async () => {
    if (!authReady || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [
        equipes,
        unidades,
        profissoes,
        cursos,
        equipesTrabalho,
        servidores,
        terceirizados,
        egressos,
        materiais,
        movimentacoes,
        missoes,
        intersticios,
        vagasAbono,
        inscricoes,
        frequencias,
        frequenciasTerceirizados,
        relatoriosMissao,
      ] = await Promise.all([
        fetchCollection<Equipe>('equipes'),
        fetchCollection<Unidade>('unidades'),
        fetchCollection<Profissao>('profissoes'),
        fetchCollection<Curso>('cursos'),
        fetchCollection<EquipeTrabalho>('equipesTrabalho'),
        fetchCollection<Servidor>('servidores'),
        fetchCollection<Terceirizado>('terceirizados'),
        fetchCollection<Egresso>('egressos'),
        fetchCollection<Material>('materiais'),
        fetchCollection<MovimentacaoEstoque>('movimentacoesEstoque', 250),
        fetchCollection<Missao>('missoes'),
        fetchCollection<Intersticio>('intersticios'),
        fetchCollection<VagaAbono>('vagasAbono'),
        fetchCollection<InscricaoAbono>('inscricoesAbono'),
        fetchCollection<FrequenciaEgressos>('frequenciasEgressos'),
        fetchCollection<FrequenciaTerceirizados>('frequenciasTerceirizados'),
        fetchCollection<RelatorioMissao>('relatoriosMissao'),
      ]);

      setData({
        equipes: equipes.sort((a, b) => a.nome.localeCompare(b.nome)),
        unidades: unidades.sort((a, b) => a.nome.localeCompare(b.nome)),
        profissoes: profissoes.sort((a, b) => a.nome.localeCompare(b.nome)),
        cursos: cursos.sort((a, b) => a.nome.localeCompare(b.nome)),
        equipesTrabalho: equipesTrabalho.sort((a, b) => a.nome.localeCompare(b.nome)),
        servidores: servidores.sort((a, b) => a.nome.localeCompare(b.nome)),
        terceirizados: terceirizados.sort((a, b) => a.nome.localeCompare(b.nome)),
        egressos: egressos.sort((a, b) => a.nome.localeCompare(b.nome)),
        materiais: materiais.sort((a, b) => a.nomeAbreviado.localeCompare(b.nomeAbreviado)),
        movimentacoes: movimentacoes.sort((a, b) =>
          (b.dataMovimentacao || '').localeCompare(a.dataMovimentacao || '')
        ),
        missoes: missoes.sort((a, b) => (b.dataPedido || '').localeCompare(a.dataPedido || '')),
        intersticios: intersticios.sort((a, b) =>
          (b.dataInicio || '').localeCompare(a.dataInicio || '')
        ),
        vagasAbono: vagasAbono.sort((a, b) =>
          (a.dataTurno || '').localeCompare(b.dataTurno || '')
        ),
        inscricoes: inscricoes.sort((a, b) =>
          (b.dataTurno || '').localeCompare(a.dataTurno || '')
        ),
        frequencias: frequencias.sort((a, b) => (b.data || '').localeCompare(a.data || '')),
        frequenciasTerceirizados: frequenciasTerceirizados.sort((a, b) =>
          (b.data || '').localeCompare(a.data || '')
        ),
        relatoriosMissao: relatoriosMissao.sort((a, b) =>
          (b.data || '').localeCompare(a.data || '')
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar dados.');
    } finally {
      setLoading(false);
    }
  }, [authReady, user, fetchCollection]);

  useEffect(() => {
    if (authReady && user) {
      reloadAll();
    } else if (authReady && !user) {
      setData(EMPTY_STATE);
    }
  }, [authReady, user, reloadAll]);

  const upsertValidacaoCampo = useCallback(
    async (params: {
      tipo: TipoPessoaOperacional;
      codigo: string;
      pessoaId: string;
      nomeExibicao: string;
      identificacao: string;
      equipeId?: string;
      equipeNome?: string;
      ativo: boolean;
      oldCodigo?: string;
    }) => {
      if (!user) return;
      const docId = buildValidacaoDocId(params.tipo, params.codigo);
      if (!docId || !FIELD_LIMITS.idPattern.test(docId)) return;

      if (params.oldCodigo) {
        const oldDocId = buildValidacaoDocId(params.tipo, params.oldCodigo);
        if (oldDocId && oldDocId !== docId) {
          try {
            await deleteDoc(doc(db, 'validacoesCampo', oldDocId));
          } catch {
            // Ignora se índice anterior não existia
          }
        }
      }

      const ref = doc(db, 'validacoesCampo', docId);
      const snap = await getDoc(ref);
      const basePayload = {
        tipo: params.tipo,
        pessoaId: params.pessoaId,
        nomeExibicao: clampString(params.nomeExibicao, FIELD_LIMITS.nome),
        identificacao: clampString(params.identificacao, 60),
        equipeId: params.equipeId || '',
        equipeNome: clampString(params.equipeNome || '', 80),
        ativo: params.ativo,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, {
          ...basePayload,
          createdBy: snap.data().createdBy || user.uid,
        });
      } else {
        await setDoc(ref, {
          ...basePayload,
          createdBy: user.uid,
        });
      }
    },
    [user]
  );

  const upsertEgressoCampo = useCallback(
    async (params: {
      egressoId: string;
      nome: string;
      regime: Egresso['regime'];
      equipeTrabalhoId?: string;
      cpf?: string;
    }) => {
      if (!user) return;
      const ref = doc(db, 'egressosCampo', params.egressoId);
      const snap = await getDoc(ref);
      const cpfMascarado = params.cpf ? maskCpf(params.cpf) : '';
      const cpfHash = params.cpf ? await hashCpfDigits(params.cpf) : '';
      const payload = {
        egressoId: params.egressoId,
        nome: clampString(params.nome, FIELD_LIMITS.nome),
        regime: params.regime,
        equipeTrabalhoId: params.equipeTrabalhoId || '',
        cpfMascarado,
        cpfHash,
        campoVisivel: true,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, {
          ...payload,
          createdBy: snap.data().createdBy || user.uid,
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdBy: user.uid,
        });
      }
    },
    [user]
  );

  const computeHorasAlocadasIntersticio = useCallback(
    async (
      intersticioId: string,
      options?: {
        vagaOverride?: { id: string; horasPorVaga: number; quantidadeVagas: number };
        excludeVagaId?: string;
        addedVagas?: Array<{ horasPorVaga: number; quantidadeVagas: number }>;
      }
    ): Promise<number> => {
      const [vagasSnap, inscSnap] = await Promise.all([
        getDocs(query(collection(db, 'vagasAbono'), where('intersticioId', '==', intersticioId), limit(500))),
        getDocs(query(collection(db, 'inscricoesAbono'), where('intersticioId', '==', intersticioId), limit(500))),
      ]);

      let totalVagasHoras = 0;
      let overrideApplied = false;
      for (const d of vagasSnap.docs) {
        if (options?.excludeVagaId && d.id === options.excludeVagaId) continue;
        if (options?.vagaOverride && d.id === options.vagaOverride.id) {
          totalVagasHoras += options.vagaOverride.horasPorVaga * options.vagaOverride.quantidadeVagas;
          overrideApplied = true;
        } else {
          const v = d.data() as Partial<VagaAbono>;
          totalVagasHoras += (Number(v.horasPorVaga) || 0) * (Number(v.quantidadeVagas) || 0);
        }
      }
      if (options?.vagaOverride && !overrideApplied) {
        totalVagasHoras += options.vagaOverride.horasPorVaga * options.vagaOverride.quantidadeVagas;
      }
      if (options?.addedVagas) {
        for (const v of options.addedVagas) {
          totalVagasHoras += (Number(v.horasPorVaga) || 0) * (Number(v.quantidadeVagas) || 0);
        }
      }

      // Eventuais inscrições avulsas (sem vaga vinculada) também consomem saldo do interstício
      let totalAvulsasHoras = 0;
      for (const d of inscSnap.docs) {
        const insc = d.data() as Partial<InscricaoAbono>;
        if (!insc.vagaId && insc.status !== 'Cancelado') {
          totalAvulsasHoras += Number(insc.horasSolicitadas) || 0;
        }
      }

      return totalVagasHoras + totalAvulsasHoras;
    },
    []
  );

  const saveRecord = useCallback(
    async (colName: string, id: string | null, payload: Record<string, unknown>) => {
      if (!user) throw new Error('Usuário não autenticado.');
      const docId = id && FIELD_LIMITS.idPattern.test(id) ? id : generateId(colName.slice(0, 8));
      const docRef = doc(db, colName, docId);
      try {
        const previousServidor =
          colName === 'servidores' && id ? data.servidores.find((s) => s.id === id) : undefined;
        const previousTerc =
          colName === 'terceirizados' && id ? data.terceirizados.find((t) => t.id === id) : undefined;

        let vagaIntersticioId = '';
        let novasHorasUsadasIntersticio: number | null = null;
        if (colName === 'vagasAbono') {
          vagaIntersticioId = String(payload.intersticioId || '');
          const horasPorVaga = Number(payload.horasPorVaga) || 0;
          const quantidadeVagas = Number(payload.quantidadeVagas) || 0;
          if (vagaIntersticioId) {
            const intObj =
              data.intersticios.find((item) => item.id === vagaIntersticioId) ||
              ((await getDoc(doc(db, 'intersticios', vagaIntersticioId))).data() as Intersticio | undefined);
            const totalCalculado = await computeHorasAlocadasIntersticio(vagaIntersticioId, {
              vagaOverride: { id: docId, horasPorVaga, quantidadeVagas },
            });
            if (intObj && totalCalculado > intObj.horasDisponibilizadas) {
              throw new Error(
                `Saldo de horas insuficiente no interstício (${intObj.horasDisponibilizadas}h disponibilizadas; esta vaga elevaria o consumo para ${totalCalculado}h).`
              );
            }
            novasHorasUsadasIntersticio = totalCalculado;
          }
        }

        if (id) {
          await updateDoc(docRef, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            ...payload,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (colName === 'vagasAbono' && vagaIntersticioId && novasHorasUsadasIntersticio !== null) {
          await updateDoc(doc(db, 'intersticios', vagaIntersticioId), {
            horasUsadas: novasHorasUsadasIntersticio,
            updatedAt: serverTimestamp(),
          });
        }

        // Espelha índices não-PII para validação e chamada no link de relatório de campo
        if (colName === 'servidores') {
          const equipeIdVal = String(payload.equipeId || '');
          const equipeObj = data.equipes.find((eq) => eq.id === equipeIdVal);
          const equipeNomeShort = formatShortTeamName(equipeObj?.nome || '');
          await upsertValidacaoCampo({
            tipo: 'servidor',
            codigo: String(payload.matricula || ''),
            pessoaId: docId,
            nomeExibicao: String(payload.nome || ''),
            identificacao: `QRA ${String(payload.qra || '')} · Mat. ${String(payload.matricula || '')}`,
            equipeId: equipeIdVal,
            equipeNome: equipeNomeShort,
            ativo: String(payload.situacao || 'Ativo') === 'Ativo',
            oldCodigo: previousServidor?.matricula,
          });
        } else if (colName === 'terceirizados') {
          await upsertValidacaoCampo({
            tipo: 'terceirizado',
            codigo: String(payload.cpf || ''),
            pessoaId: docId,
            nomeExibicao: String(payload.nome || ''),
            identificacao: String(payload.funcao || 'Terceirizado'),
            ativo: true,
            oldCodigo: previousTerc?.cpf,
          });
        } else if (colName === 'egressos') {
          await upsertEgressoCampo({
            egressoId: docId,
            nome: String(payload.nome || ''),
            regime: payload.regime as Egresso['regime'],
            equipeTrabalhoId: String(payload.equipeTrabalhoId || ''),
            cpf: String(payload.cpf || ''),
          });
        }

        await reloadAll();
        return docId;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Saldo de horas insuficiente')) {
          throw err;
        }
        handleFirestoreError(err, id ? OperationType.UPDATE : OperationType.CREATE, `${colName}/${docId}`);
      }
    },
    [
      user,
      data.equipes,
      data.servidores,
      data.terceirizados,
      data.intersticios,
      computeHorasAlocadasIntersticio,
      upsertValidacaoCampo,
      upsertEgressoCampo,
      reloadAll,
    ]
  );

  const deleteRecord = useCallback(
    async (colName: string, id: string) => {
      if (!user) throw new Error('Usuário não autenticado.');
      try {
        let deletedVagaIntersticioId = '';
        if (colName === 'vagasAbono') {
          deletedVagaIntersticioId = data.vagasAbono.find((v) => v.id === id)?.intersticioId || '';
        }

        if (colName === 'servidores') {
          const srv = data.servidores.find((s) => s.id === id);
          if (srv) {
            const codeId = buildValidacaoDocId('servidor', srv.matricula);
            if (codeId) {
              try {
                await deleteDoc(doc(db, 'validacoesCampo', codeId));
              } catch {
                // Ignora se índice não existir
              }
            }
          }
        } else if (colName === 'terceirizados') {
          const terc = data.terceirizados.find((t) => t.id === id);
          if (terc) {
            const codeId = buildValidacaoDocId('terceirizado', terc.cpf);
            if (codeId) {
              try {
                await deleteDoc(doc(db, 'validacoesCampo', codeId));
              } catch {
                // Ignora se índice não existir
              }
            }
          }
        } else if (colName === 'egressos') {
          try {
            await deleteDoc(doc(db, 'egressosCampo', id));
          } catch {
            // Ignora se espelho não existir
          }
        }

        await deleteDoc(doc(db, colName, id));

        if (colName === 'vagasAbono' && deletedVagaIntersticioId) {
          const novoTotal = await computeHorasAlocadasIntersticio(deletedVagaIntersticioId, {
            excludeVagaId: id,
          });
          await updateDoc(doc(db, 'intersticios', deletedVagaIntersticioId), {
            horasUsadas: novoTotal,
            updatedAt: serverTimestamp(),
          });
        }

        await reloadAll();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      }
    },
    [user, data.servidores, data.terceirizados, data.vagasAbono, computeHorasAlocadasIntersticio, reloadAll]
  );

  const criarVagasAbonoEmLote = useCallback(
    async (
      vagas: Array<{
        intersticioId: string;
        missaoId?: string;
        atividade: string;
        local?: string;
        dataTurno: string;
        equipeDiaId?: string;
        equipeDiaNome?: string;
        horaInicio?: string;
        horaFim?: string;
        horasPorVaga: number;
        quantidadeVagas: number;
        obs?: string;
      }>
    ) => {
      if (!user) throw new Error('Usuário não autenticado.');
      if (vagas.length === 0) return;

      // Valida saldo disponível por interstício antes de gravar o lote
      const groupedByIntersticio = new Map<string, Array<{ horasPorVaga: number; quantidadeVagas: number }>>();
      for (const v of vagas) {
        const list = groupedByIntersticio.get(v.intersticioId) || [];
        list.push({ horasPorVaga: v.horasPorVaga, quantidadeVagas: v.quantidadeVagas });
        groupedByIntersticio.set(v.intersticioId, list);
      }

      const newTotalsByIntersticio = new Map<string, number>();
      for (const [intId, addedVagas] of groupedByIntersticio.entries()) {
        const intObj =
          data.intersticios.find((i) => i.id === intId) ||
          ((await getDoc(doc(db, 'intersticios', intId))).data() as Intersticio | undefined);
        const totalComLote = await computeHorasAlocadasIntersticio(intId, { addedVagas });
        if (intObj && totalComLote > intObj.horasDisponibilizadas) {
          throw new Error(
            `Saldo de horas insuficiente no interstício (${intObj.horasDisponibilizadas}h disponibilizadas; o lote elevaria o consumo para ${totalComLote}h).`
          );
        }
        newTotalsByIntersticio.set(intId, totalComLote);
      }

      // Firestore writeBatch suporta até 500 operações por lote
      for (let i = 0; i < vagas.length; i += 400) {
        const chunk = vagas.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const v of chunk) {
          const vagaId = generateId('vaga');
          batch.set(doc(db, 'vagasAbono', vagaId), {
            intersticioId: v.intersticioId,
            missaoId: v.missaoId || '',
            atividade: clampString(v.atividade, 140),
            local: clampString(v.local || '', 160),
            dataTurno: v.dataTurno,
            equipeDiaId: v.equipeDiaId || '',
            equipeDiaNome: clampString(v.equipeDiaNome || '', 80),
            horaInicio: clampString(v.horaInicio || '', 10),
            horaFim: clampString(v.horaFim || '', 10),
            horasPorVaga: v.horasPorVaga,
            quantidadeVagas: v.quantidadeVagas,
            obs: clampString(v.obs || '', 400),
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'vagasAbono');
        }
      }

      try {
        const updateBatch = writeBatch(db);
        for (const [intId, total] of newTotalsByIntersticio.entries()) {
          updateBatch.update(doc(db, 'intersticios', intId), {
            horasUsadas: total,
            updatedAt: serverTimestamp(),
          });
        }
        await updateBatch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'intersticios');
      }

      await reloadAll();
    },
    [user, data.intersticios, computeHorasAlocadasIntersticio, reloadAll]
  );

  // Valida matrícula (servidor) ou CPF (terceirizado) via índice não-PII (funciona em guia anônima sem login)
  const validarPessoaCampo = useCallback(
    async (tipo: TipoPessoaOperacional, codigo: string): Promise<ValidacaoCampo | null> => {
      const docId = buildValidacaoDocId(tipo, codigo);
      if (!docId || !FIELD_LIMITS.idPattern.test(docId)) {
        return null;
      }

      try {
        const ref = doc(db, 'validacoesCampo', docId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const rec = { id: snap.id, ...(snap.data() as Omit<ValidacaoCampo, 'id'>) };
          if (rec.tipo === 'servidor' && !rec.equipeNome && user) {
            const srvObj = data.servidores.find((s) => s.id === rec.pessoaId);
            if (srvObj) {
              const eqObj = data.equipes.find((eq) => eq.id === srvObj.equipeId);
              const eqNome = formatShortTeamName(eqObj?.nome || '');
              rec.equipeId = srvObj.equipeId;
              rec.equipeNome = eqNome;
              try {
                await upsertValidacaoCampo({
                  tipo: 'servidor',
                  codigo: srvObj.matricula,
                  pessoaId: srvObj.id,
                  nomeExibicao: srvObj.nome,
                  identificacao: rec.identificacao,
                  equipeId: srvObj.equipeId,
                  equipeNome: eqNome,
                  ativo: srvObj.situacao === 'Ativo',
                });
              } catch {
                // Ignora caso não haja permissão para atualizar índice
              }
            }
          }
          return rec;
        }
      } catch {
        // Fallback para registros em memória caso o usuário esteja autenticado no painel
      }

      if (!user) {
        return null;
      }

      if (tipo === 'servidor') {
        const clean = normalizeMatriculaCode(codigo);
        const found = data.servidores.find((s) => normalizeMatriculaCode(s.matricula) === clean);
        if (found) {
          const eqObj = data.equipes.find((eq) => eq.id === found.equipeId);
          const eqNome = formatShortTeamName(eqObj?.nome || '');
          const record: ValidacaoCampo = {
            id: docId,
            tipo: 'servidor',
            pessoaId: found.id,
            nomeExibicao: found.nome,
            identificacao: `QRA ${found.qra} · Mat. ${found.matricula}`,
            equipeId: found.equipeId,
            equipeNome: eqNome,
            ativo: found.situacao === 'Ativo',
            createdBy: found.createdBy,
          };
          try {
            await upsertValidacaoCampo({
              tipo: 'servidor',
              codigo: found.matricula,
              pessoaId: found.id,
              nomeExibicao: found.nome,
              identificacao: record.identificacao,
              equipeId: found.equipeId,
              equipeNome: eqNome,
              ativo: record.ativo,
            });
          } catch {
            // Não impede retorno se não tiver permissão de escrita no índice
          }
          return record;
        }
      } else {
        const digits = normalizeCpfDigits(codigo);
        const found = data.terceirizados.find((t) => normalizeCpfDigits(t.cpf) === digits);
        if (found) {
          const record: ValidacaoCampo = {
            id: docId,
            tipo: 'terceirizado',
            pessoaId: found.id,
            nomeExibicao: found.nome,
            identificacao: found.funcao,
            ativo: true,
            createdBy: found.createdBy,
          };
          try {
            await upsertValidacaoCampo({
              tipo: 'terceirizado',
              codigo: found.cpf,
              pessoaId: found.id,
              nomeExibicao: found.nome,
              identificacao: found.funcao,
              ativo: true,
            });
          } catch {
            // Não impede retorno
          }
          return record;
        }
      }

      return null;
    },
    [user, data.equipes, data.servidores, data.terceirizados, upsertValidacaoCampo]
  );

  // Movimentação atômica de estoque (sempre motivada; suporta pedido em campo via campoActorId)
  const registrarMovimentacaoEstoque = useCallback(
    async (params: {
      material: Material;
      tipoMovimentacao: TipoMovimentacaoEstoque;
      quantidade: number;
      novaCondicao?: Material['condicao'];
      motivo: string;
      missaoId?: string;
      responsavelNome: string;
      dataMovimentacao: string;
      campoActorId?: string;
    }) => {
      const actorUid = user?.uid || params.campoActorId;
      if (!actorUid) throw new Error('Usuário não autenticado.');
      const { material, tipoMovimentacao, quantidade, novaCondicao, motivo, missaoId, responsavelNome, dataMovimentacao } =
        params;

      const motivoLimpo = clampString(motivo, FIELD_LIMITS.motivo);
      if (motivoLimpo.length < 3) {
        throw new Error('Toda movimentação deve possuir motivação válida (mínimo 3 caracteres).');
      }
      if (quantidade < 1) {
        throw new Error('A quantidade deve ser maior ou igual a 1.');
      }

      let estoqueTotal = material.estoqueTotal;
      let qtdEmUso = material.qtdEmUso;
      let qtdDanificados = material.qtdDanificados;
      const condicaoAnterior = material.condicao;
      let condicaoFinal = material.condicao;
      const disponiveis = Math.max(0, estoqueTotal - qtdEmUso - qtdDanificados);

      if (tipoMovimentacao === 'entrada_compra' || tipoMovimentacao === 'entrada_oficio') {
        if (material.categoria === 'controlado') {
          throw new Error('Para Material Controlado, cadastre a nova unidade tombada individualmente.');
        }
        estoqueTotal += quantidade;
        condicaoFinal = 'Disponível';
      } else if (tipoMovimentacao === 'saida_emprestimo') {
        if (quantidade > disponiveis) {
          throw new Error(`Saldo disponível insuficiente (${disponiveis} disponível).`);
        }
        qtdEmUso += quantidade;
        condicaoFinal = material.categoria === 'controlado' ? 'Em Uso' : material.condicao;
      } else if (tipoMovimentacao === 'saida_permanente') {
        if (quantidade > disponiveis) {
          throw new Error(`Saldo disponível insuficiente para baixa (${disponiveis} disponível).`);
        }
        estoqueTotal -= quantidade;
      } else if (tipoMovimentacao === 'mudanca_condicao') {
        const destino = novaCondicao || 'Danificado';
        condicaoFinal = destino;
        if (material.categoria === 'controlado') {
          qtdEmUso = destino === 'Em Uso' ? 1 : 0;
          qtdDanificados = destino === 'Danificado' ? 1 : 0;
        } else {
          if (destino === 'Danificado') {
            if (quantidade > disponiveis + qtdEmUso) {
              throw new Error('Quantidade excede itens disponíveis/em uso para marcar como danificado.');
            }
            const tirarDeEmUso = Math.min(qtdEmUso, quantidade);
            qtdEmUso -= tirarDeEmUso;
            qtdDanificados += quantidade;
          } else if (destino === 'Disponível') {
            if (qtdEmUso >= quantidade) {
              qtdEmUso -= quantidade;
            } else if (qtdDanificados >= quantidade) {
              qtdDanificados -= quantidade;
            } else {
              const deUso = Math.min(qtdEmUso, quantidade);
              const resto = quantidade - deUso;
              qtdEmUso -= deUso;
              qtdDanificados = Math.max(0, qtdDanificados - resto);
            }
          } else if (destino === 'Em Uso') {
            if (quantidade > disponiveis) {
              throw new Error('Quantidade excede o saldo disponível para colocar em uso.');
            }
            qtdEmUso += quantidade;
          }
        }
      }

      if (qtdEmUso + qtdDanificados > estoqueTotal) {
        throw new Error('Operação resultaria em estoque disponível negativo.');
      }

      const batch = writeBatch(db);
      const matRef = doc(db, 'materiais', material.id);
      batch.update(matRef, {
        estoqueTotal,
        qtdEmUso,
        qtdDanificados,
        condicao: condicaoFinal,
        updatedAt: serverTimestamp(),
      });

      const movId = generateId('mov');
      const movRef = doc(db, 'movimentacoesEstoque', movId);
      const movPayload: Record<string, unknown> = {
        materialId: material.id,
        materialNome: clampString(material.nomeAbreviado, 80),
        categoria: material.categoria,
        tipoMovimentacao,
        quantidade,
        condicaoAnterior,
        condicaoNova: condicaoFinal,
        motivo: motivoLimpo,
        responsavelNome: clampString(responsavelNome, FIELD_LIMITS.nome),
        dataMovimentacao,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
      };
      if (missaoId) movPayload.missaoId = missaoId;
      batch.set(movRef, movPayload);

      try {
        await batch.commit();
        if (user) {
          await reloadAll();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `materiais/${material.id}`);
      }
    },
    [user, reloadAll]
  );

  // Sincroniza inscrição de abono mantendo horasUsadas vinculadas às vagas criadas (+ eventuais avulsas)
  const salvarInscricaoComIntersticio = useCallback(
    async (params: {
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
      status: InscricaoAbono['status'];
      obs: string;
    }) => {
      if (!user) throw new Error('Usuário não autenticado.');
      const {
        id,
        intersticio,
        vagaId,
        servidor,
        dataTurno,
        equipeDiaNome,
        horasSolicitadas,
        disponibilidadeHoras,
        atividadeMissao,
        local,
        status,
        obs,
      } = params;
      const inscId = id || generateId('insc');

      const vagasDoIntHoras = data.vagasAbono
        .filter((v) => v.intersticioId === intersticio.id)
        .reduce((acc, v) => acc + v.horasPorVaga * v.quantidadeVagas, 0);

      const outrasAvulsas = data.inscricoes.filter(
        (i) => i.intersticioId === intersticio.id && i.id !== inscId && !i.vagaId && i.status !== 'Cancelado'
      );
      const avulsasAtualHoras = !vagaId && status !== 'Cancelado' ? horasSolicitadas : 0;
      const totalHoras =
        vagasDoIntHoras +
        outrasAvulsas.reduce((acc, item) => acc + item.horasSolicitadas, 0) +
        avulsasAtualHoras;

      const batch = writeBatch(db);
      const inscRef = doc(db, 'inscricoesAbono', inscId);
      const dispVal =
        disponibilidadeHoras !== undefined && Number.isFinite(Number(disponibilidadeHoras))
          ? Math.max(0, Math.min(1000, Number(disponibilidadeHoras)))
          : undefined;
      const payload: Record<string, unknown> = {
        intersticioId: intersticio.id,
        vagaId: vagaId || '',
        servidorId: servidor.id,
        servidorNome: clampString(servidor.nome, FIELD_LIMITS.nome),
        servidorQra: clampString(servidor.qra, FIELD_LIMITS.qra),
        dataTurno,
        equipeDiaNome: clampString(equipeDiaNome || '', 80),
        horasSolicitadas,
        ...(dispVal !== undefined ? { disponibilidadeHoras: dispVal } : {}),
        atividadeMissao: clampString(atividadeMissao, 160),
        local: clampString(local, 160),
        status,
        obs: clampString(obs, 400),
      };

      if (id) {
        batch.update(inscRef, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(inscRef, {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const intRef = doc(db, 'intersticios', intersticio.id);
      batch.update(intRef, {
        horasUsadas: totalHoras,
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        await reloadAll();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `inscricoesAbono/${inscId}`);
      }
    },
    [user, data.vagasAbono, data.inscricoes, reloadAll]
  );

  // Inscrição pública via link (funciona tanto em guia anônima sem login Google quanto com sessão autenticada)
  const registrarInscricaoPublica = useCallback(
    async (params: {
      intersticio: Intersticio;
      vaga: VagaAbono;
      servidorId: string;
      servidorNome: string;
      servidorQra: string;
      disponibilidadeHoras?: number;
      equipeDiaNome?: string;
    }): Promise<{ id: string; status: 'Inscrito' | 'Reserva' }> => {
      const {
        intersticio,
        vaga,
        servidorId,
        servidorNome,
        servidorQra,
        disponibilidadeHoras,
        equipeDiaNome,
      } = params;
      const inscSnap = await getDocs(
        query(
          collection(db, 'inscricoesAbono'),
          where('status', 'in', ['Inscrito', 'Confirmado', 'Reserva', 'Cancelado']),
          limit(250)
        )
      );
      const existentesDoIntersticio = inscSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<InscricaoAbono, 'id'>) }))
        .filter((i) => i.intersticioId === intersticio.id);

      const duplicada = existentesDoIntersticio.some(
        (i) => i.vagaId === vaga.id && i.servidorId === servidorId && i.status !== 'Cancelado'
      );
      if (duplicada) {
        throw new Error('Você já possui inscrição ativa para esta vaga de abono.');
      }

      const ocupadas = existentesDoIntersticio.filter(
        (i) => i.vagaId === vaga.id && (i.status === 'Inscrito' || i.status === 'Confirmado')
      ).length;

      const statusCalculado: 'Inscrito' | 'Reserva' =
        ocupadas < vaga.quantidadeVagas ? 'Inscrito' : 'Reserva';

      const equipeResolvida =
        equipeDiaNome ||
        resolveEquipeDoDia({
          dataTurno: vaga.dataTurno,
          vagaEquipeId: vaga.equipeDiaId,
          vagaEquipeNome: vaga.equipeDiaNome,
          escalaDataBase: intersticio.escalaDataBase,
          escalaEquipes: intersticio.escalaEquipes,
        }).equipeNome ||
        '';

      const dispVal =
        disponibilidadeHoras !== undefined && Number(disponibilidadeHoras) > 0
          ? Math.min(1000, Math.round(Number(disponibilidadeHoras)))
          : 0;

      const inscId = generateId('insc');
      try {
        await setDoc(doc(db, 'inscricoesAbono', inscId), {
          intersticioId: intersticio.id,
          vagaId: vaga.id,
          servidorId,
          servidorNome: clampString(servidorNome, FIELD_LIMITS.nome),
          servidorQra: clampString(servidorQra || 'SERV', FIELD_LIMITS.qra),
          dataTurno: vaga.dataTurno,
          equipeDiaNome: clampString(equipeResolvida, 80),
          horasSolicitadas: vaga.horasPorVaga,
          ...(dispVal > 0 ? { disponibilidadeHoras: dispVal } : {}),
          atividadeMissao: clampString(vaga.atividade, 160),
          local: clampString(vaga.local || '', 160),
          status: statusCalculado,
          obs: '',
          createdBy: user ? user.uid : `srv_${servidorId}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (user) {
          await reloadAll();
        }
        return { id: inscId, status: statusCalculado };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inscricoesAbono/${inscId}`);
      }
    },
    [user, reloadAll]
  );

  // Cancelamento público pelo próprio servidor da inscrição pendente feita via link
  const cancelarInscricaoPublica = useCallback(
    async (inscricaoId: string) => {
      try {
        await updateDoc(doc(db, 'inscricoesAbono', inscricaoId), {
          status: 'Cancelado',
          updatedAt: serverTimestamp(),
        });
        if (user) {
          await reloadAll();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inscricoesAbono/${inscricaoId}`);
      }
    },
    [user, reloadAll]
  );

  // Distribuição automática de vagas no interstício (promove inscritos/reservas e preenche vagas ociosas)
  const distribuirVagasAutomaticamente = useCallback(
    async (params: {
      intersticio: Intersticio;
      preencherVagasOciosas: boolean;
    }): Promise<{
      confirmadasDeInscritos: number;
      alocacoesAutomaticas: number;
      vagasRestantes: number;
      avisos: string[];
    }> => {
      if (!user) throw new Error('Usuário não autenticado.');
      const { intersticio, preencherVagasOciosas } = params;

      const vagasDoInt = [...data.vagasAbono]
        .filter((v) => v.intersticioId === intersticio.id)
        .sort((a, b) => (a.dataTurno || '').localeCompare(b.dataTurno || ''));

      if (vagasDoInt.length === 0) {
        throw new Error('Crie ao menos uma vaga de abono neste interstício antes de executar a distribuição.');
      }

      const inscDoInt = data.inscricoes.filter((i) => i.intersticioId === intersticio.id);
      const servidoresMap = new Map<string, Servidor>(data.servidores.map((s) => [s.id, s]));
      const avisos: string[] = [];

      // Carga já confirmada e datas ocupadas por servidor no interstício
      const horasConfirmadasPorSrv = new Map<string, number>();
      const datasConfirmadasPorSrv = new Map<string, Set<string>>();
      const datasQualquerInscPorSrv = new Map<string, Set<string>>();

      for (const i of inscDoInt) {
        if (i.status === 'Cancelado') continue;
        const setAll = datasQualquerInscPorSrv.get(i.servidorId) || new Set<string>();
        if (i.dataTurno) setAll.add(i.dataTurno);
        datasQualquerInscPorSrv.set(i.servidorId, setAll);

        if (i.status === 'Confirmado') {
          horasConfirmadasPorSrv.set(
            i.servidorId,
            (horasConfirmadasPorSrv.get(i.servidorId) || 0) + (Number(i.horasSolicitadas) || 0)
          );
          const setConf = datasConfirmadasPorSrv.get(i.servidorId) || new Set<string>();
          if (i.dataTurno) setConf.add(i.dataTurno);
          datasConfirmadasPorSrv.set(i.servidorId, setConf);
        }
      }

      const getPenaltyRank = (srv?: Servidor): number => {
        const texto = (srv?.penalizacaoBonificacao || '').toLowerCase();
        if (texto.includes('penal')) return 2;
        if (texto.includes('bonif')) return 0;
        return 1;
      };

      const ops: Array<
        | { type: 'update'; refPath: string; data: Record<string, unknown> }
        | { type: 'set'; refPath: string; data: Record<string, unknown> }
      > = [];

      let confirmadasDeInscritos = 0;
      let alocacoesAutomaticas = 0;
      let vagasRestantes = 0;

      const remainingSlotsByVaga = new Map<string, number>();
      const inscritosNaVagaSet = new Map<string, Set<string>>();

      // 1ª Passada: confirma inscritos/reservas respeitando capacidade da vaga e evitando choque na mesma data
      for (const vaga of vagasDoInt) {
        const ligadas = inscDoInt.filter((i) => i.vagaId === vaga.id && i.status !== 'Cancelado');
        const setSrvVaga = new Set(ligadas.map((i) => i.servidorId));
        inscritosNaVagaSet.set(vaga.id, setSrvVaga);

        const jaConfirmados = ligadas.filter((i) => i.status === 'Confirmado').length;
        let vagasLivres = Math.max(0, vaga.quantidadeVagas - jaConfirmados);

        const candidatos = ligadas
          .filter((i) => i.status === 'Inscrito' || i.status === 'Reserva')
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === 'Inscrito' ? -1 : 1;
            const sa = servidoresMap.get(a.servidorId);
            const sb = servidoresMap.get(b.servidorId);
            const ativoA = sa?.situacao === 'Ativo' ? 0 : 1;
            const ativoB = sb?.situacao === 'Ativo' ? 0 : 1;
            if (ativoA !== ativoB) return ativoA - ativoB;
            const hA = horasConfirmadasPorSrv.get(a.servidorId) || 0;
            const hB = horasConfirmadasPorSrv.get(b.servidorId) || 0;
            if (hA !== hB) return hA - hB;
            return getPenaltyRank(sa) - getPenaltyRank(sb);
          });

        for (const cand of candidatos) {
          if (vagasLivres <= 0) break;
          const srv = servidoresMap.get(cand.servidorId);
          if (srv && srv.situacao !== 'Ativo') {
            avisos.push(`${cand.servidorQra || cand.servidorNome} ignorado (${srv.situacao}).`);
            continue;
          }
          const datasSrv = datasConfirmadasPorSrv.get(cand.servidorId) || new Set<string>();
          if (vaga.dataTurno && datasSrv.has(vaga.dataTurno)) {
            avisos.push(
              `${cand.servidorQra || cand.servidorNome} já possui escala confirmada em ${vaga.dataTurno}.`
            );
            continue;
          }

          ops.push({
            type: 'update',
            refPath: `inscricoesAbono/${cand.id}`,
            data: {
              status: 'Confirmado',
              obs: clampString(cand.obs || 'Confirmado via distribuição automática.', 400),
              updatedAt: serverTimestamp(),
            },
          });

          vagasLivres -= 1;
          confirmadasDeInscritos += 1;
          horasConfirmadasPorSrv.set(
            cand.servidorId,
            (horasConfirmadasPorSrv.get(cand.servidorId) || 0) + vaga.horasPorVaga
          );
          if (vaga.dataTurno) {
            datasSrv.add(vaga.dataTurno);
            datasConfirmadasPorSrv.set(cand.servidorId, datasSrv);
          }
        }

        remainingSlotsByVaga.set(vaga.id, vagasLivres);
      }

      // 2ª Passada (opcional): preenche postos ociosos por rodízio de menor carga entre servidores ativos
      const servidoresAtivos = data.servidores.filter((s) => s.situacao === 'Ativo');
      for (const vaga of vagasDoInt) {
        let vagasLivres = remainingSlotsByVaga.get(vaga.id) || 0;
        if (preencherVagasOciosas && vagasLivres > 0 && servidoresAtivos.length > 0) {
          const jaNaVaga = inscritosNaVagaSet.get(vaga.id) || new Set<string>();
          const elegiveis = servidoresAtivos
            .filter((srv) => {
              if (jaNaVaga.has(srv.id)) return false;
              const datasConf = datasConfirmadasPorSrv.get(srv.id);
              if (vaga.dataTurno && datasConf?.has(vaga.dataTurno)) return false;
              return true;
            })
            .sort((a, b) => {
              const hA = horasConfirmadasPorSrv.get(a.id) || 0;
              const hB = horasConfirmadasPorSrv.get(b.id) || 0;
              if (hA !== hB) return hA - hB;
              const penDiff = getPenaltyRank(a) - getPenaltyRank(b);
              if (penDiff !== 0) return penDiff;
              return a.nome.localeCompare(b.nome, 'pt-BR');
            });

          for (const srv of elegiveis) {
            if (vagasLivres <= 0) break;
            const inscId = generateId('insc');
            const eqDiaResolvida = resolveEquipeDoDia({
              dataTurno: vaga.dataTurno,
              vagaEquipeId: vaga.equipeDiaId,
              vagaEquipeNome: vaga.equipeDiaNome,
              escalaDataBase: intersticio.escalaDataBase,
              escalaEquipes: intersticio.escalaEquipes,
            }).equipeNome;
            ops.push({
              type: 'set',
              refPath: `inscricoesAbono/${inscId}`,
              data: {
                intersticioId: intersticio.id,
                vagaId: vaga.id,
                servidorId: srv.id,
                servidorNome: clampString(srv.nome, FIELD_LIMITS.nome),
                servidorQra: clampString(srv.qra, FIELD_LIMITS.qra),
                dataTurno: vaga.dataTurno,
                equipeDiaNome: clampString(eqDiaResolvida || '', 80),
                horasSolicitadas: vaga.horasPorVaga,
                atividadeMissao: clampString(vaga.atividade, 160),
                local: clampString(vaga.local || '', 160),
                status: 'Confirmado',
                obs: 'Alocado automaticamente por rodízio de carga horária.',
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
            });

            vagasLivres -= 1;
            alocacoesAutomaticas += 1;
            jaNaVaga.add(srv.id);
            horasConfirmadasPorSrv.set(
              srv.id,
              (horasConfirmadasPorSrv.get(srv.id) || 0) + vaga.horasPorVaga
            );
            const datasConf = datasConfirmadasPorSrv.get(srv.id) || new Set<string>();
            if (vaga.dataTurno) datasConf.add(vaga.dataTurno);
            datasConfirmadasPorSrv.set(srv.id, datasConf);
          }
        }
        vagasRestantes += vagasLivres;
      }

      for (let i = 0; i < ops.length; i += 400) {
        const chunk = ops.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const op of chunk) {
          const [col, docId] = op.refPath.split('/');
          const ref = doc(db, col, docId);
          if (op.type === 'update') {
            batch.update(ref, op.data);
          } else {
            batch.set(ref, op.data);
          }
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `intersticios/${intersticio.id}/distribuicao`);
        }
      }

      if (ops.length > 0) {
        await reloadAll();
      }

      return {
        confirmadasDeInscritos,
        alocacoesAutomaticas,
        vagasRestantes,
        avisos: avisos.slice(0, 6),
      };
    },
    [user, data.vagasAbono, data.inscricoes, data.servidores, reloadAll]
  );

  // Salvar Frequência de Egressos + itens + conferência de materiais em batch atômico
  const salvarFrequenciaCompleta = useCallback(
    async (params: {
      intersticioId: string;
      missaoId?: string;
      equipeTrabalhoId?: string;
      dataRegistro: string;
      obsGeral: string;
      itens: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[];
      conferencias: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[];
    }) => {
      if (!user) throw new Error('Usuário não autenticado.');
      const freqId = generateId('freq');
      const totalPresentes = params.itens.filter((i) => i.presente).length;

      const batch = writeBatch(db);
      const freqRef = doc(db, 'frequenciasEgressos', freqId);
      const header: Record<string, unknown> = {
        intersticioId: params.intersticioId,
        data: params.dataRegistro,
        totalPresentes,
        obsGeral: clampString(params.obsGeral, 600),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.missaoId) header.missaoId = params.missaoId;
      if (params.equipeTrabalhoId) header.equipeTrabalhoId = params.equipeTrabalhoId;
      batch.set(freqRef, header);

      for (const item of params.itens) {
        const itemId = generateId('fitem');
        batch.set(doc(db, 'frequenciasEgressos', freqId, 'itens', itemId), {
          egressoId: item.egressoId,
          egressoNome: clampString(item.egressoNome, FIELD_LIMITS.nome),
          presente: item.presente,
          avaliacao: item.avaliacao,
          obs: clampString(item.obs, 400),
          createdBy: user.uid,
        });
      }

      for (const conf of params.conferencias) {
        const confId = generateId('fconf');
        batch.set(doc(db, 'frequenciasEgressos', freqId, 'conferencias', confId), {
          materialId: conf.materialId,
          tombo: clampString(conf.tombo, FIELD_LIMITS.tombo),
          nomeAbreviado: clampString(conf.nomeAbreviado, FIELD_LIMITS.nomeCurto),
          quantidade: conf.quantidade,
          condicao: conf.condicao,
          conferido: conf.conferido,
          obs: clampString(conf.obs, 400),
          createdBy: user.uid,
        });
      }

      try {
        await batch.commit();
        await reloadAll();
        return freqId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `frequenciasEgressos/${freqId}`);
      }
    },
    [user, reloadAll]
  );

  // Salvar Frequência de Terceirizados + itens em batch atômico
  const salvarFrequenciaTerceirizadosCompleta = useCallback(
    async (params: {
      intersticioId?: string;
      missaoId?: string;
      equipeTrabalhoId?: string;
      dataRegistro: string;
      obsGeral: string;
      itens: Omit<FrequenciaTerceirizadoItem, 'id' | 'createdBy'>[];
    }) => {
      if (!user) throw new Error('Usuário não autenticado.');
      const freqId = generateId('fterc');
      const totalPresentes = params.itens.filter((i) => i.presente).length;

      const batch = writeBatch(db);
      const freqRef = doc(db, 'frequenciasTerceirizados', freqId);
      const header: Record<string, unknown> = {
        data: params.dataRegistro,
        totalPresentes,
        obsGeral: clampString(params.obsGeral, 600),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.intersticioId) header.intersticioId = params.intersticioId;
      if (params.missaoId) header.missaoId = params.missaoId;
      if (params.equipeTrabalhoId) header.equipeTrabalhoId = params.equipeTrabalhoId;
      batch.set(freqRef, header);

      for (const item of params.itens) {
        const itemId = generateId('ftitem');
        batch.set(doc(db, 'frequenciasTerceirizados', freqId, 'itens', itemId), {
          terceirizadoId: item.terceirizadoId,
          terceirizadoNome: clampString(item.terceirizadoNome, FIELD_LIMITS.nome),
          funcao: clampString(item.funcao, FIELD_LIMITS.funcao),
          presente: item.presente,
          avaliacao: item.avaliacao,
          obs: clampString(item.obs, 400),
          createdBy: user.uid,
        });
      }

      try {
        await batch.commit();
        await reloadAll();
        return freqId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `frequenciasTerceirizados/${freqId}`);
      }
    },
    [user, reloadAll]
  );

  const descartarRascunhoRelatorioCampo = useCallback(
    async (missaoId: string, encarregadoId: string, campoActorId?: string) => {
      const actorUid = user?.uid || campoActorId;
      if (!actorUid || !missaoId || !encarregadoId) return;
      const draftId = buildCampoDraftDocId(missaoId, encarregadoId);

      const listSubIds = async (subName: string): Promise<string[]> => {
        const subRef = collection(db, 'relatoriosMissao', draftId, subName);
        const q =
          user && canReadAll
            ? query(subRef, limit(200))
            : query(subRef, where('createdBy', '==', actorUid), limit(200));
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.id);
      };

      try {
        const draftRef = doc(db, 'relatoriosMissao', draftId);
        const draftSnap = await getDoc(draftRef);
        if (!draftSnap.exists()) return;
        if (draftSnap.data().status !== 'Rascunho') return;

        const [compIds, egIds, matIds, fotoIds] = await Promise.all([
          listSubIds('componentes'),
          listSubIds('egressos'),
          listSubIds('materiais'),
          listSubIds('fotos'),
        ]);

        const subDeletes = [
          ...compIds.map((id) => doc(db, 'relatoriosMissao', draftId, 'componentes', id)),
          ...egIds.map((id) => doc(db, 'relatoriosMissao', draftId, 'egressos', id)),
          ...matIds.map((id) => doc(db, 'relatoriosMissao', draftId, 'materiais', id)),
          ...fotoIds.map((id) => doc(db, 'relatoriosMissao', draftId, 'fotos', id)),
        ];

        for (let i = 0; i < subDeletes.length; i += 400) {
          const b = writeBatch(db);
          for (const ref of subDeletes.slice(i, i + 400)) {
            b.delete(ref);
          }
          await b.commit();
        }

        await deleteDoc(draftRef);
        if (user) {
          await reloadAll();
        }
      } catch (err) {
        console.warn('Falha ao limpar rascunho em nuvem:', err);
      }
    },
    [user, canReadAll, reloadAll]
  );

  const carregarRascunhoRelatorioCampo = useCallback(
    async (
      missaoId: string,
      encarregadoId: string,
      campoActorId?: string
    ): Promise<{
      draftId: string;
      relatorio: RelatorioMissao;
      componentes: RelatorioComponente[];
      egressos: FrequenciaEgressoItem[];
      materiais: ConferenciaMaterialItem[];
      fotos: RelatorioFoto[];
    } | null> => {
      if (!missaoId || !encarregadoId) return null;
      const draftId = buildCampoDraftDocId(missaoId, encarregadoId);
      const actorUid = user?.uid || campoActorId;

      try {
        const snap = await getDoc(doc(db, 'relatoriosMissao', draftId));
        if (!snap.exists()) return null;
        const headerData = snap.data() as Omit<RelatorioMissao, 'id'>;
        if (headerData.status !== 'Rascunho') return null;

        const querySub = <T extends { id: string }>(subName: string) => {
          const subRef = collection(db, 'relatoriosMissao', draftId, subName);
          if (user && canReadAll) {
            return getDocs(query(subRef, limit(200)));
          }
          const ownerId = actorUid || headerData.createdBy;
          return getDocs(query(subRef, where('createdBy', '==', ownerId), limit(200)));
        };

        const [compSnap, egSnap, matSnap, fotoSnap] = await Promise.all([
          querySub<RelatorioComponente>('componentes'),
          querySub<FrequenciaEgressoItem>('egressos'),
          querySub<ConferenciaMaterialItem>('materiais'),
          querySub<RelatorioFoto>('fotos'),
        ]);

        return {
          draftId,
          relatorio: { id: snap.id, ...headerData },
          componentes: compSnap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<RelatorioComponente, 'id'>) })
          ),
          egressos: egSnap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<FrequenciaEgressoItem, 'id'>) })
          ),
          materiais: matSnap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<ConferenciaMaterialItem, 'id'>) })
          ),
          fotos: fotoSnap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<RelatorioFoto, 'id'>) })
          ),
        };
      } catch {
        return null;
      }
    },
    [user, canReadAll]
  );

  // Sincronização incremental de rascunho contínuo (somente itens novos/alterados/removidos)
  const salvarRascunhoRelatorioCampo = useCallback(
    async (params: {
      missao: Missao;
      localDemanda: string;
      dataExecucao: string;
      horaInicio: string;
      encarregadoTipo: 'servidor' | 'terceirizado';
      encarregadoId: string;
      encarregadoNome: string;
      descricaoServico: string;
      componentes: (Omit<RelatorioComponente, 'id' | 'createdBy'> & { id?: string })[];
      egressos: (Omit<FrequenciaEgressoItem, 'id' | 'createdBy'> & { id?: string })[];
      materiais: (Omit<ConferenciaMaterialItem, 'id' | 'createdBy'> & { id?: string })[];
      fotos: (Omit<RelatorioFoto, 'id' | 'createdBy'> & { id: string })[];
      campoActorId?: string;
    }): Promise<{
      draftId: string;
      componentesIds: string[];
      egressosIds: string[];
      materiaisIds: string[];
      fotosIds: string[];
    }> => {
      const actorUid = user?.uid || params.campoActorId;
      if (!actorUid) throw new Error('Usuário ou encarregado não validado.');

      const draftId = buildCampoDraftDocId(params.missao.id, params.encarregadoId);
      const draftRef = doc(db, 'relatoriosMissao', draftId);
      const existingSnap = await getDoc(draftRef);
      const headerExists = existingSnap.exists();
      const effectiveActor = headerExists
        ? String(existingSnap.data()?.createdBy || actorUid)
        : actorUid;

      const queryExistingSub = async (subName: string) => {
        const subRef = collection(db, 'relatoriosMissao', draftId, subName);
        if (user && canReadAll) {
          return getDocs(query(subRef, limit(200)));
        }
        return getDocs(query(subRef, where('createdBy', '==', effectiveActor), limit(200)));
      };

      const existingCompIds = new Set<string>();
      const existingEgIds = new Set<string>();
      const existingMatIds = new Set<string>();
      const existingFotoIds = new Set<string>();

      if (headerExists) {
        const [cSnap, eSnap, mSnap, fSnap] = await Promise.all([
          queryExistingSub('componentes'),
          queryExistingSub('egressos'),
          queryExistingSub('materiais'),
          queryExistingSub('fotos'),
        ]);
        cSnap.docs.forEach((d) => existingCompIds.add(d.id));
        eSnap.docs.forEach((d) => existingEgIds.add(d.id));
        mSnap.docs.forEach((d) => existingMatIds.add(d.id));
        fSnap.docs.forEach((d) => existingFotoIds.add(d.id));
      }

      const batch = writeBatch(db);
      const fotosLimitadas = params.fotos.slice(0, FIELD_LIMITS.maxFotosRelatorio);

      const headerFields = {
        missaoTitulo: clampString(params.missao.titulo, 160),
        localDemanda: clampString(params.localDemanda, 200),
        data: params.dataExecucao,
        horaInicio: params.horaInicio,
        encarregadoTipo: params.encarregadoTipo,
        encarregadoId: params.encarregadoId,
        encarregadoNome: clampString(params.encarregadoNome, FIELD_LIMITS.nome),
        descricaoServico: clampString(params.descricaoServico, FIELD_LIMITS.descricaoServico),
        status: 'Rascunho' as const,
        qtdComponentes: params.componentes.length,
        qtdEgressos: params.egressos.length,
        qtdMateriais: params.materiais.length,
        qtdFotos: fotosLimitadas.length,
        updatedAt: serverTimestamp(),
      };

      if (headerExists) {
        batch.update(draftRef, headerFields);
      } else {
        batch.set(draftRef, {
          missaoId: params.missao.id,
          ...headerFields,
          createdBy: effectiveActor,
          createdAt: serverTimestamp(),
        });
      }

      // Componentes
      const nextCompIds: string[] = [];
      const nextCompSet = new Set<string>();
      for (const comp of params.componentes) {
        const cId =
          comp.id && FIELD_LIMITS.idPattern.test(comp.id)
            ? comp.id
            : `${comp.tipo}_${comp.pessoaId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        nextCompIds.push(cId);
        nextCompSet.add(cId);
        const cRef = doc(db, 'relatoriosMissao', draftId, 'componentes', cId);
        if (existingCompIds.has(cId)) {
          batch.update(cRef, {
            nome: clampString(comp.nome, FIELD_LIMITS.nome),
            identificacao: clampString(comp.identificacao, 60),
          });
        } else {
          batch.set(cRef, {
            tipo: comp.tipo,
            pessoaId: comp.pessoaId,
            nome: clampString(comp.nome, FIELD_LIMITS.nome),
            identificacao: clampString(comp.identificacao, 60),
            createdBy: effectiveActor,
          });
        }
      }
      existingCompIds.forEach((id) => {
        if (!nextCompSet.has(id)) {
          batch.delete(doc(db, 'relatoriosMissao', draftId, 'componentes', id));
        }
      });

      // Egressos
      const nextEgIds: string[] = [];
      const nextEgSet = new Set<string>();
      for (const eg of params.egressos) {
        const eId =
          eg.id && FIELD_LIMITS.idPattern.test(eg.id)
            ? eg.id
            : `eg_${eg.egressoId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        nextEgIds.push(eId);
        nextEgSet.add(eId);
        const eRef = doc(db, 'relatoriosMissao', draftId, 'egressos', eId);
        if (existingEgIds.has(eId)) {
          batch.update(eRef, {
            presente: eg.presente,
            avaliacao: eg.avaliacao,
            obs: clampString(eg.obs, 400),
          });
        } else {
          batch.set(eRef, {
            egressoId: eg.egressoId,
            egressoNome: clampString(eg.egressoNome, FIELD_LIMITS.nome),
            presente: eg.presente,
            avaliacao: eg.avaliacao,
            obs: clampString(eg.obs, 400),
            createdBy: effectiveActor,
          });
        }
      }
      existingEgIds.forEach((id) => {
        if (!nextEgSet.has(id)) {
          batch.delete(doc(db, 'relatoriosMissao', draftId, 'egressos', id));
        }
      });

      // Materiais
      const nextMatIds: string[] = [];
      const nextMatSet = new Set<string>();
      params.materiais.forEach((mat, idx) => {
        const mId =
          mat.id && FIELD_LIMITS.idPattern.test(mat.id)
            ? mat.id
            : `mat_${idx}_${mat.materialId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        nextMatIds.push(mId);
        nextMatSet.add(mId);
        const mRef = doc(db, 'relatoriosMissao', draftId, 'materiais', mId);
        if (existingMatIds.has(mId)) {
          const updateMat: Record<string, unknown> = {
            quantidade: mat.quantidade,
            condicao: mat.condicao,
            conferido: mat.conferido,
            justificativaDivergencia: clampString(mat.justificativaDivergencia, 500),
            obs: clampString(mat.obs, 400),
          };
          if (typeof mat.quantidadePrevista === 'number') {
            updateMat.quantidadePrevista = mat.quantidadePrevista;
          }
          batch.update(mRef, updateMat);
        } else {
          const createMat: Record<string, unknown> = {
            materialId: mat.materialId,
            tombo: clampString(mat.tombo, FIELD_LIMITS.tombo),
            nomeAbreviado: clampString(mat.nomeAbreviado, FIELD_LIMITS.nomeCurto),
            quantidade: mat.quantidade,
            condicao: mat.condicao,
            conferido: mat.conferido,
            obs: clampString(mat.obs, 400),
            createdBy: effectiveActor,
          };
          if (typeof mat.quantidadePrevista === 'number') {
            createMat.quantidadePrevista = mat.quantidadePrevista;
          }
          if (mat.justificativaDivergencia) {
            createMat.justificativaDivergencia = clampString(mat.justificativaDivergencia, 500);
          }
          batch.set(mRef, createMat);
        }
      });
      existingMatIds.forEach((id) => {
        if (!nextMatSet.has(id)) {
          batch.delete(doc(db, 'relatoriosMissao', draftId, 'materiais', id));
        }
      });

      // Fotos (nunca re-envia imagemData se o documento já existe; atualiza apenas legenda/momento)
      const nextFotoIds: string[] = [];
      const nextFotoSet = new Set<string>();
      for (const foto of fotosLimitadas) {
        const fId =
          foto.id && FIELD_LIMITS.idPattern.test(foto.id) ? foto.id : generateId('foto');
        nextFotoIds.push(fId);
        nextFotoSet.add(fId);
        const fRef = doc(db, 'relatoriosMissao', draftId, 'fotos', fId);
        if (existingFotoIds.has(fId)) {
          batch.update(fRef, {
            legenda: clampString(foto.legenda, 200),
            momento: foto.momento || 'Geral',
          });
        } else {
          batch.set(fRef, {
            imagemData: foto.imagemData,
            legenda: clampString(foto.legenda, 200),
            momento: foto.momento || 'Geral',
            registradoEm: clampString(foto.registradoEm, 20),
            createdBy: effectiveActor,
          });
        }
      }
      existingFotoIds.forEach((id) => {
        if (!nextFotoSet.has(id)) {
          batch.delete(doc(db, 'relatoriosMissao', draftId, 'fotos', id));
        }
      });

      try {
        await batch.commit();
        return {
          draftId,
          componentesIds: nextCompIds,
          egressosIds: nextEgIds,
          materiaisIds: nextMatIds,
          fotosIds: nextFotoIds,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `relatoriosMissao/${draftId}`);
      }
    },
    [user, canReadAll]
  );

  // Salvar Relatório de Missão completo (componentes + egressos + conferência de material + fotos comprimidas; suporta campo sem login)
  const salvarRelatorioMissaoCompleto = useCallback(
    async (params: {
      missao: Missao;
      localDemanda: string;
      dataExecucao: string;
      horaInicio: string;
      encarregadoTipo: 'servidor' | 'terceirizado';
      encarregadoId: string;
      encarregadoNome: string;
      descricaoServico: string;
      componentes: Omit<RelatorioComponente, 'id' | 'createdBy'>[];
      egressos: Omit<FrequenciaEgressoItem, 'id' | 'createdBy'>[];
      materiais: Omit<ConferenciaMaterialItem, 'id' | 'createdBy'>[];
      fotos?: Omit<RelatorioFoto, 'id' | 'createdBy'>[];
      campoActorId?: string;
      limparRascunho?: boolean;
    }) => {
      const actorUid = user?.uid || params.campoActorId;
      if (!actorUid) throw new Error('Usuário ou encarregado não validado.');
      const relId = generateId('relm');
      const batch = writeBatch(db);
      const fotosLimitadas = (params.fotos || []).slice(0, FIELD_LIMITS.maxFotosRelatorio);

      batch.set(doc(db, 'relatoriosMissao', relId), {
        missaoId: params.missao.id,
        missaoTitulo: clampString(params.missao.titulo, 160),
        localDemanda: clampString(params.localDemanda, 200),
        data: params.dataExecucao,
        horaInicio: params.horaInicio,
        encarregadoTipo: params.encarregadoTipo,
        encarregadoId: params.encarregadoId,
        encarregadoNome: clampString(params.encarregadoNome, FIELD_LIMITS.nome),
        descricaoServico: clampString(params.descricaoServico, FIELD_LIMITS.descricaoServico),
        status: 'Finalizado',
        qtdComponentes: params.componentes.length,
        qtdEgressos: params.egressos.length,
        qtdMateriais: params.materiais.length,
        qtdFotos: fotosLimitadas.length,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const comp of params.componentes) {
        const compId = generateId('comp');
        batch.set(doc(db, 'relatoriosMissao', relId, 'componentes', compId), {
          tipo: comp.tipo,
          pessoaId: comp.pessoaId,
          nome: clampString(comp.nome, FIELD_LIMITS.nome),
          identificacao: clampString(comp.identificacao, 60),
          createdBy: actorUid,
        });
      }

      for (const eg of params.egressos) {
        const egId = generateId('releg');
        batch.set(doc(db, 'relatoriosMissao', relId, 'egressos', egId), {
          egressoId: eg.egressoId,
          egressoNome: clampString(eg.egressoNome, FIELD_LIMITS.nome),
          presente: eg.presente,
          avaliacao: eg.avaliacao,
          obs: clampString(eg.obs, 400),
          createdBy: actorUid,
        });
      }

      for (const mat of params.materiais) {
        const matId = generateId('relmat');
        const matPayload: Record<string, unknown> = {
          materialId: mat.materialId,
          tombo: clampString(mat.tombo, FIELD_LIMITS.tombo),
          nomeAbreviado: clampString(mat.nomeAbreviado, FIELD_LIMITS.nomeCurto),
          quantidade: mat.quantidade,
          condicao: mat.condicao,
          conferido: mat.conferido,
          obs: clampString(mat.obs, 400),
          createdBy: actorUid,
        };
        if (typeof mat.quantidadePrevista === 'number') {
          matPayload.quantidadePrevista = mat.quantidadePrevista;
        }
        if (mat.justificativaDivergencia) {
          matPayload.justificativaDivergencia = clampString(mat.justificativaDivergencia, 500);
        }
        batch.set(doc(db, 'relatoriosMissao', relId, 'materiais', matId), matPayload);
      }

      for (const foto of fotosLimitadas) {
        const fotoId = generateId('foto');
        batch.set(doc(db, 'relatoriosMissao', relId, 'fotos', fotoId), {
          imagemData: foto.imagemData,
          legenda: clampString(foto.legenda, 200),
          momento: foto.momento || 'Geral',
          registradoEm: clampString(foto.registradoEm, 20),
          createdBy: actorUid,
        });
      }

      try {
        await batch.commit();
        if (params.limparRascunho) {
          await descartarRascunhoRelatorioCampo(
            params.missao.id,
            params.encarregadoId,
            params.campoActorId
          );
        }
        if (user) {
          await reloadAll();
        }
        return relId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `relatoriosMissao/${relId}`);
      }
    },
    [user, reloadAll, descartarRascunhoRelatorioCampo]
  );

  const carregarSubcolecoesFrequencia = useCallback(async (frequenciaId: string) => {
    try {
      const [itensSnap, confSnap] = await Promise.all([
        getDocs(query(collection(db, 'frequenciasEgressos', frequenciaId, 'itens'), limit(200))),
        getDocs(query(collection(db, 'frequenciasEgressos', frequenciaId, 'conferencias'), limit(200))),
      ]);
      return {
        itens: itensSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FrequenciaEgressoItem, 'id'>) })),
        conferencias: confSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConferenciaMaterialItem, 'id'>) })),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `frequenciasEgressos/${frequenciaId}`);
    }
  }, []);

  const carregarSubcolecoesFreqTerceirizados = useCallback(async (frequenciaId: string) => {
    try {
      const itensSnap = await getDocs(
        query(collection(db, 'frequenciasTerceirizados', frequenciaId, 'itens'), limit(200))
      );
      return {
        itens: itensSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FrequenciaTerceirizadoItem, 'id'>),
        })),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `frequenciasTerceirizados/${frequenciaId}`);
    }
  }, []);

  const carregarSubcolecoesRelatorio = useCallback(async (relatorioId: string) => {
    try {
      const [compSnap, egSnap, matSnap, fotoSnap] = await Promise.all([
        getDocs(query(collection(db, 'relatoriosMissao', relatorioId, 'componentes'), limit(200))),
        getDocs(query(collection(db, 'relatoriosMissao', relatorioId, 'egressos'), limit(200))),
        getDocs(query(collection(db, 'relatoriosMissao', relatorioId, 'materiais'), limit(200))),
        getDocs(query(collection(db, 'relatoriosMissao', relatorioId, 'fotos'), limit(20))),
      ]);
      return {
        componentes: compSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RelatorioComponente, 'id'>) })),
        egressos: egSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FrequenciaEgressoItem, 'id'>) })),
        materiais: matSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConferenciaMaterialItem, 'id'>) })),
        fotos: fotoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RelatorioFoto, 'id'>) })),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `relatoriosMissao/${relatorioId}`);
    }
  }, []);

  // Carga inicial opcional por ação explícita do usuário
  const carregarBaseInicial = useCallback(async () => {
    if (!user) throw new Error('Usuário não autenticado.');
    const batch = writeBatch(db);
    const uid = user.uid;

    const eqAlfa = 'eq_alfa';
    const eqCeman = 'eq_ceman';
    const unSobreira = 'un_sobreira';
    const unCeman = 'un_ceman';
    const profJard = 'prof_jardineiro';
    const profPedr = 'prof_pedreiro';
    const profEncManut = 'prof_enc_manutencao';
    const curNr35 = 'cur_nr35';
    const curJard = 'cur_jardinagem';
    const etCapina = 'et_capina_norte';
    const etManut = 'et_manut_predial';

    batch.set(doc(db, 'equipes', eqAlfa), { nome: 'Equipe Alfa', sigla: 'ALFA', descricao: 'Plantão operacional diurno', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'equipes', eqCeman), { nome: 'Equipe CEMAN', sigla: 'CEMAN', descricao: 'Centro de Manutenção e Capina', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    batch.set(doc(db, 'unidades', unSobreira), { nome: 'UP Sobreira', sigla: 'UPS', municipio: 'Região Metropolitana', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'unidades', unCeman), { nome: 'Base CEMAN', sigla: 'CEMAN', municipio: 'Região Metropolitana', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    batch.set(doc(db, 'profissoes', profJard), { nome: 'Jardineiro / Capinador', area: 'Conservação Externa', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'profissoes', profPedr), { nome: 'Pedreiro de Manutenção', area: 'Obras e Reparos', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'profissoes', profEncManut), { nome: 'Encarregado de Manutenção Predial', area: 'Coordenação Técnica', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    batch.set(doc(db, 'cursos', curNr35), { nome: 'NR-35 Trabalho em Altura', cargaHoraria: 8, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'cursos', curJard), { nome: 'Operação de Roçadeira e Paisagismo', cargaHoraria: 20, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    batch.set(doc(db, 'equipesTrabalho', etCapina), { nome: 'Frente Capina e Limpeza 01', frente: 'Área Externa e Perímetro', encarregadoPadrao: 'Carlos Eduardo Tavares', cor: 'emerald', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(doc(db, 'equipesTrabalho', etManut), { nome: 'Frente Manutenção Predial 01', frente: 'Alvenaria e Pintura', encarregadoPadrao: 'Marcos Antônio Lima', cor: 'cobalt', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });

    const serv1 = 'serv_tavares';
    const serv2 = 'serv_oliveira';
    batch.set(doc(db, 'servidores', serv1), {
      matricula: '304112-0',
      nome: 'Carlos Eduardo Tavares',
      qra: 'TAVARES',
      equipeId: eqCeman,
      telefone: '(85) 99812-4410',
      unidadeId: unSobreira,
      penalizacaoBonificacao: 'Bonificação +12h por coordenação CEMAN',
      situacao: 'Ativo',
      dataInicioSituacao: '2026-01-01',
      dataFimSituacao: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'servidores', serv2), {
      matricula: '305980-4',
      nome: 'Rafael Mendes Oliveira',
      qra: 'OLIVEIRA',
      equipeId: eqAlfa,
      telefone: '(85) 99744-1029',
      unidadeId: unSobreira,
      penalizacaoBonificacao: 'Sem ocorrências',
      situacao: 'Ativo',
      dataInicioSituacao: '2026-01-01',
      dataFimSituacao: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'terceirizados', 'terc_marcos'), {
      cpf: '412.889.320-11',
      nome: 'Marcos Antônio Lima',
      profissaoId: profEncManut,
      funcao: 'Encarregado de Manutenção Predial',
      obs: 'Responsável técnico por frentes de alvenaria e hidráulica.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Índices não-PII para validação por matrícula/CPF no link de relatório de campo e abonos
    batch.set(doc(db, 'validacoesCampo', 'srv_3041120'), {
      tipo: 'servidor',
      pessoaId: serv1,
      nomeExibicao: 'Carlos Eduardo Tavares',
      identificacao: 'QRA TAVARES · Mat. 304112-0',
      equipeId: eqCeman,
      equipeNome: 'CEMAN',
      ativo: true,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'validacoesCampo', 'srv_3059804'), {
      tipo: 'servidor',
      pessoaId: serv2,
      nomeExibicao: 'Rafael Mendes Oliveira',
      identificacao: 'QRA OLIVEIRA · Mat. 305980-4',
      equipeId: eqAlfa,
      equipeNome: 'Alfa',
      ativo: true,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'validacoesCampo', 'terc_41288932011'), {
      tipo: 'terceirizado',
      pessoaId: 'terc_marcos',
      nomeExibicao: 'Marcos Antônio Lima',
      identificacao: 'Encarregado de Manutenção Predial',
      ativo: true,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'egressos', 'eg_joao'), {
      cpf: '618.221.903-44',
      rg: '2004010334-1',
      nome: 'João Batista Ferreira',
      fotoPasta: 'egressos_fotos/61822190344_joao_batista_ferreira.jpg',
      fotoData: '',
      regime: 'Semiaberto',
      profissaoId: profJard,
      cursoIds: [curJard],
      equipeTrabalhoId: etCapina,
      obs: 'Experiência com roçadeira costal e poda preventiva.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'egressos', 'eg_pedro'), {
      cpf: '709.512.880-02',
      rg: '2006088912-5',
      nome: 'Pedro Henrique Sousa',
      fotoPasta: 'egressos_fotos/70951288002_pedro_henrique_sousa.jpg',
      fotoData: '',
      regime: 'Monitorado',
      profissaoId: profPedr,
      cursoIds: [curNr35],
      equipeTrabalhoId: etManut,
      obs: 'Atua em reparos de alvenaria e pintura.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const [hashJoao, hashPedro] = await Promise.all([
      hashCpfDigits('618.221.903-44'),
      hashCpfDigits('709.512.880-02'),
    ]);

    // Visão não-PII de egressos para chamada de campo
    batch.set(doc(db, 'egressosCampo', 'eg_joao'), {
      egressoId: 'eg_joao',
      nome: 'João Batista Ferreira',
      regime: 'Semiaberto',
      equipeTrabalhoId: etCapina,
      cpfMascarado: maskCpf('618.221.903-44'),
      cpfHash: hashJoao,
      campoVisivel: true,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'egressosCampo', 'eg_pedro'), {
      egressoId: 'eg_pedro',
      nome: 'Pedro Henrique Sousa',
      regime: 'Monitorado',
      equipeTrabalhoId: etManut,
      cpfMascarado: maskCpf('709.512.880-02'),
      cpfHash: hashPedro,
      campoVisivel: true,
      createdBy: uid,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'materiais', 'mat_rocadeira_01'), {
      categoria: 'controlado',
      tombo: 'ceman0001',
      nomeAbreviado: 'Roçadeira Costal Stihl',
      descricao: 'Roçadeira a gasolina 2T com cinto de sustentação',
      estoqueTotal: 1,
      qtdEmUso: 0,
      qtdDanificados: 0,
      condicao: 'Disponível',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'materiais', 'mat_enxada'), {
      categoria: 'uso',
      tombo: '',
      nomeAbreviado: 'Enxada Larga Cabo Madeira',
      descricao: 'Ferramenta manual para capina e limpeza de solo',
      estoqueTotal: 18,
      qtdEmUso: 4,
      qtdDanificados: 1,
      condicao: 'Disponível',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'materiais', 'mat_fio_nylon'), {
      categoria: 'consumo',
      tombo: '',
      nomeAbreviado: 'Fio de Nylon 3.0mm (Rolo)',
      descricao: 'Carretel de reposição para roçadeira',
      estoqueTotal: 25,
      qtdEmUso: 5,
      qtdDanificados: 0,
      condicao: 'Disponível',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'missoes', 'mis_perimetro_norte'), {
      titulo: 'Capina e Limpeza do Perímetro Norte',
      local: 'UP Sobreira — Perímetro Norte',
      dataInicioPrevisto: '2026-12-12',
      prazoPrevisto: '2026-12-16',
      equipeTrabalhoId: etCapina,
      encarregadoTipo: 'servidor',
      encarregadoId: serv1,
      encarregadoNome: 'Carlos Eduardo Tavares',
      materiaisPrevistos: [
        {
          materialId: 'mat_enxada',
          tombo: '',
          nomeAbreviado: 'Enxada Larga Cabo Madeira',
          quantidadePrevista: 5,
        },
        {
          materialId: 'mat_rocadeira_01',
          tombo: 'ceman0001',
          nomeAbreviado: 'Roçadeira Costal Stihl',
          quantidadePrevista: 1,
        },
      ],
      descricao: 'Roçagem de vegetação alta, remoção de entulho leve e desobstrução de canaletas pluviais.',
      status: 'Em Andamento',
      solicitante: 'Diretoria UP Sobreira',
      dataPedido: '2026-12-10',
      responsavelPedido: 'Dir. Adjunto Martins',
      contatoResponsavel: '(85) 3101-4400',
      suite: 'SUITE-2026.004189-2',
      inicioExecucao: '2026-12-12',
      fimExecucao: '',
      obs: 'Priorizar acesso ao portão de serviço.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'missoes', 'mis_manut_mpce'), {
      titulo: 'Manutenção Predial e Pintura Externa',
      local: 'Sede MP CE',
      dataInicioPrevisto: '2026-12-15',
      prazoPrevisto: '2026-12-19',
      equipeTrabalhoId: etManut,
      encarregadoTipo: 'terceirizado',
      encarregadoId: 'terc_marcos',
      encarregadoNome: 'Marcos Antônio Lima',
      materiaisPrevistos: [
        {
          materialId: 'mat_fio_nylon',
          tombo: '',
          nomeAbreviado: 'Fio de Nylon 3.0mm (Rolo)',
          quantidadePrevista: 2,
        },
      ],
      descricao: 'Reparos pontuais de alvenaria, impermeabilização e pintura do muro frontal.',
      status: 'Solicitada',
      solicitante: 'Ministério Público do Ceará',
      dataPedido: '2026-12-11',
      responsavelPedido: 'Coord. Engenharia MP CE',
      contatoResponsavel: '(85) 3452-3700',
      suite: 'SUITE-2026.004215-8',
      inicioExecucao: '',
      fimExecucao: '',
      obs: 'Acesso liberado das 07h30 às 16h30.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'intersticios', 'int_dez_2026_1'), {
      nome: '1º Interstício Dezembro/2026 — UP Sobreira / CEMAN',
      dataInicio: '2026-12-01',
      dataFim: '2026-12-20',
      horasDisponibilizadas: 240,
      horasUsadas: 20,
      status: 'Em Execução',
      obs: 'Distribuição de abonos para escolta e coordenação de frentes CEMAN.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'vagasAbono', 'vaga_capina_01'), {
      intersticioId: 'int_dez_2026_1',
      missaoId: '',
      atividade: 'Capina / Limpeza',
      local: '',
      dataTurno: '2026-12-14',
      horaInicio: '07:00',
      horaFim: '',
      horasPorVaga: 10,
      quantidadeVagas: 1,
      obs: 'Escolta e supervisão da frente de capina externa.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'vagasAbono', 'vaga_manut_01'), {
      intersticioId: 'int_dez_2026_1',
      missaoId: '',
      atividade: 'Manutenção Predial',
      local: '',
      dataTurno: '2026-12-16',
      horaInicio: '07:00',
      horaFim: '',
      horasPorVaga: 10,
      quantidadeVagas: 1,
      obs: 'Acompanhamento de equipe de alvenaria e pintura.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'inscricoesAbono', 'insc_demo_01'), {
      intersticioId: 'int_dez_2026_1',
      vagaId: 'vaga_capina_01',
      servidorId: serv1,
      servidorNome: 'Carlos Eduardo Tavares',
      servidorQra: 'TAVARES',
      dataTurno: '2026-12-14',
      horasSolicitadas: 10,
      atividadeMissao: 'Capina / Limpeza',
      local: 'Sede MP CE',
      status: 'Confirmado',
      obs: 'Escala homologada.',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await reloadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed_batch');
    }
  }, [user, reloadAll]);

  return {
    data,
    loading,
    error,
    reloadAll,
    saveRecord,
    deleteRecord,
    criarVagasAbonoEmLote,
    validarPessoaCampo,
    registrarMovimentacaoEstoque,
    salvarInscricaoComIntersticio,
    registrarInscricaoPublica,
    cancelarInscricaoPublica,
    distribuirVagasAutomaticamente,
    salvarFrequenciaCompleta,
    salvarFrequenciaTerceirizadosCompleta,
    salvarRelatorioMissaoCompleto,
    carregarRascunhoRelatorioCampo,
    salvarRascunhoRelatorioCampo,
    descartarRascunhoRelatorioCampo,
    carregarSubcolecoesFrequencia,
    carregarSubcolecoesFreqTerceirizados,
    carregarSubcolecoesRelatorio,
    carregarBaseInicial,
  };
}
