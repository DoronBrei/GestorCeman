/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AbonosView } from './components/AbonosView';
import { AlmoxarifadoView } from './components/AlmoxarifadoView';
import { AuxiliaresView } from './components/AuxiliaresView';
import { CalendarioView } from './components/CalendarioView';
import { ControleAcessoView } from './components/ControleAcessoView';
import { DashboardView } from './components/DashboardView';
import { EgressosView } from './components/EgressosView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FrequenciaEgressosView } from './components/FrequenciaEgressosView';
import { FrequenciaTerceirizadosView } from './components/FrequenciaTerceirizadosView';
import { InscricaoAbonoPublicView } from './components/InscricaoAbonoPublicView';
import { IntersticiosView } from './components/IntersticiosView';
import { Layout } from './components/Layout';
import { LoginScreen } from './components/LoginScreen';
import { MissoesView } from './components/MissoesView';
import { RelatorioCampoPublicView } from './components/RelatorioCampoPublicView';
import { RelatoriosGeraisView } from './components/RelatoriosGeraisView';
import { ServidoresView } from './components/ServidoresView';
import { TerceirizadosView } from './components/TerceirizadosView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useCemanData } from './hooks/useCemanData';
import { AppSection } from './types/ceman';

function getInitialRouteParams(): {
  isFieldMode: boolean;
  missaoId?: string;
  isInscricaoMode: boolean;
  intersticioId?: string;
} {
  if (typeof window === 'undefined') {
    return { isFieldMode: false, isInscricaoMode: false };
  }
  const params = new URLSearchParams(window.location.search);
  const modo = params.get('modo');
  return {
    isFieldMode: modo === 'relatorio-campo',
    missaoId: params.get('missao') || undefined,
    isInscricaoMode: modo === 'inscricao-abono',
    intersticioId: params.get('intersticio') || undefined,
  };
}

function CemanWorkspace() {
  const { user, authReady, isAdmin, isAuthorized } = useAuth();
  const initialRoute = getInitialRouteParams();

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [selectedIntersticioId, setSelectedIntersticioId] = useState<string | undefined>(undefined);
  const [missoesInitialTab, setMissoesInitialTab] = useState<'lista' | 'relatorios' | undefined>(undefined);
  const [preselectedMissaoId, setPreselectedMissaoId] = useState<string | undefined>(undefined);
  const [fieldReportMode, setFieldReportMode] = useState<boolean>(initialRoute.isFieldMode);
  const [fieldMissaoId, setFieldMissaoId] = useState<string | undefined>(initialRoute.missaoId);
  const [inscricaoPublicMode, setInscricaoPublicMode] = useState<boolean>(
    initialRoute.isInscricaoMode
  );
  const [publicIntersticioId, setPublicIntersticioId] = useState<string | undefined>(
    initialRoute.intersticioId
  );

  const {
    data,
    loading,
    error,
    reloadAll,
    saveRecord,
    deleteRecord,
    validarPessoaCampo,
    criarVagasAbonoEmLote,
    registrarMovimentacaoEstoque,
    salvarInscricaoComIntersticio,
    registrarInscricaoPublica,
    cancelarInscricaoPublica,
    distribuirVagasAutomaticamente,
    salvarFrequenciaCompleta,
    salvarFrequenciaTerceirizadosCompleta,
    salvarRelatorioMissaoCompleto,
    carregarSubcolecoesFrequencia,
    carregarSubcolecoesFreqTerceirizados,
    carregarSubcolecoesRelatorio,
    carregarRascunhoRelatorioCampo,
    salvarRascunhoRelatorioCampo,
    descartarRascunhoRelatorioCampo,
    carregarBaseInicial,
  } = useCemanData();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Inicializando Gestor CEMAN...</div>
      </div>
    );
  }

  const handleAbrirRelatorioCampo = (missaoId?: string) => {
    setInscricaoPublicMode(false);
    setFieldMissaoId(missaoId);
    setFieldReportMode(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('intersticio');
      url.searchParams.set('modo', 'relatorio-campo');
      if (missaoId) {
        url.searchParams.set('missao', missaoId);
      } else {
        url.searchParams.delete('missao');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleAbrirInscricaoPublica = (intersticioId?: string) => {
    setFieldReportMode(false);
    setPublicIntersticioId(intersticioId);
    setInscricaoPublicMode(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('missao');
      url.searchParams.set('modo', 'inscricao-abono');
      if (intersticioId) {
        url.searchParams.set('intersticio', intersticioId);
      } else {
        url.searchParams.delete('intersticio');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSairModoPublico = () => {
    setFieldReportMode(false);
    setInscricaoPublicMode(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('modo');
      url.searchParams.delete('missao');
      url.searchParams.delete('intersticio');
      window.history.replaceState({}, '', url.toString());
    }
  };

  if (fieldReportMode) {
    return (
      <RelatorioCampoPublicView
        state={data}
        initialMissaoId={fieldMissaoId}
        canReturnToPanel={Boolean(user && (isAdmin || isAuthorized))}
        onBackToApp={handleSairModoPublico}
        onValidarPessoa={validarPessoaCampo}
        onLoadRascunho={carregarRascunhoRelatorioCampo}
        onSaveRascunho={salvarRascunhoRelatorioCampo}
        onDiscardRascunho={descartarRascunhoRelatorioCampo}
        onSaveRelatorio={salvarRelatorioMissaoCompleto}
        onMovimentarEstoque={registrarMovimentacaoEstoque}
      />
    );
  }

  if (inscricaoPublicMode) {
    return (
      <InscricaoAbonoPublicView
        state={data}
        initialIntersticioId={publicIntersticioId}
        canReturnToPanel={Boolean(user && (isAdmin || isAuthorized))}
        onBackToApp={handleSairModoPublico}
        onValidarPessoa={validarPessoaCampo}
        onRegistrarInscricao={registrarInscricaoPublica}
        onCancelarInscricao={cancelarInscricaoPublica}
      />
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const handleAbrirRelatorioDaMissao = (missaoId: string) => {
    setPreselectedMissaoId(missaoId);
    setMissoesInitialTab('relatorios');
    setActiveSection('missoes');
  };

  return (
    <Layout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onRefresh={reloadAll}
      loading={loading}
    >
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {activeSection === 'dashboard' && (
        <DashboardView
          state={data}
          loading={loading}
          onNavigate={setActiveSection}
          onNovoRelatorioMissao={() => {
            setMissoesInitialTab('relatorios');
            setActiveSection('missoes');
          }}
          onSeedInitial={carregarBaseInicial}
        />
      )}

      {activeSection === 'intersticios' && (
        <IntersticiosView
          state={data}
          onSave={saveRecord}
          onDelete={deleteRecord}
          onAbrirInscricaoPublica={handleAbrirInscricaoPublica}
          onAbrirAbonos={(id) => {
            setSelectedIntersticioId(id);
            setActiveSection('abonos');
          }}
        />
      )}

      {activeSection === 'calendario' && (
        <CalendarioView
          state={data}
          onIrParaMissoes={() => setActiveSection('missoes')}
          onAbrirRelatorioMissao={handleAbrirRelatorioDaMissao}
          onAbrirRelatorioCampo={handleAbrirRelatorioCampo}
        />
      )}

      {activeSection === 'frequencia-terceirizados' && (
        <FrequenciaTerceirizadosView
          state={data}
          onSaveCompleta={salvarFrequenciaTerceirizadosCompleta}
          onLoadSubcolecoes={carregarSubcolecoesFreqTerceirizados}
          onDelete={deleteRecord}
        />
      )}

      {activeSection === 'frequencia-egressos' && (
        <FrequenciaEgressosView
          state={data}
          onSaveCompleta={salvarFrequenciaCompleta}
          onLoadSubcolecoes={carregarSubcolecoesFrequencia}
          onDelete={deleteRecord}
        />
      )}

      {activeSection === 'abonos' && (
        <AbonosView
          state={data}
          selectedIntersticioId={selectedIntersticioId}
          onSelectIntersticioId={setSelectedIntersticioId}
          onIrParaIntersticios={() => setActiveSection('intersticios')}
          onSave={saveRecord}
          onDelete={deleteRecord}
          onCreateVagasLote={criarVagasAbonoEmLote}
          onSaveInscricao={salvarInscricaoComIntersticio}
          onAbrirInscricaoPublica={handleAbrirInscricaoPublica}
          onDistribuirVagas={distribuirVagasAutomaticamente}
        />
      )}

      {activeSection === 'missoes' && (
        <MissoesView
          state={data}
          initialTab={missoesInitialTab}
          onConsumedInitialTab={() => setMissoesInitialTab(undefined)}
          preselectedMissaoId={preselectedMissaoId}
          onClearPreselectedMissao={() => setPreselectedMissaoId(undefined)}
          onSave={saveRecord}
          onDelete={deleteRecord}
          onMovimentar={registrarMovimentacaoEstoque}
          onSaveRelatorio={salvarRelatorioMissaoCompleto}
          onLoadSubcolecoesRelatorio={carregarSubcolecoesRelatorio}
          onAbrirRelatorioCampo={handleAbrirRelatorioCampo}
        />
      )}

      {activeSection === 'almoxarifado' && (
        <AlmoxarifadoView
          state={data}
          onSave={saveRecord}
          onDelete={deleteRecord}
          onMovimentar={registrarMovimentacaoEstoque}
        />
      )}

      {activeSection === 'servidores' && (
        <ServidoresView state={data} onSave={saveRecord} onDelete={deleteRecord} />
      )}

      {activeSection === 'terceirizados' && (
        <TerceirizadosView state={data} onSave={saveRecord} onDelete={deleteRecord} />
      )}

      {activeSection === 'egressos' && (
        <EgressosView state={data} onSave={saveRecord} onDelete={deleteRecord} />
      )}

      {activeSection === 'auxiliares' && (
        <AuxiliaresView state={data} onSave={saveRecord} onDelete={deleteRecord} />
      )}

      {activeSection === 'relatorios' && <RelatoriosGeraisView state={data} />}

      {activeSection === 'acesso' && isAdmin && <ControleAcessoView />}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CemanWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
