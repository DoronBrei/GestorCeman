import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Shield,
  Users,
  UserCheck,
  UserCog,
  X,
  Clock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppSection } from '../types/ceman';

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Painel Geral', icon: LayoutDashboard, group: 'Visão Geral' },
  { id: 'intersticios', label: 'Interstícios', icon: CalendarRange, group: 'Cronograma' },
  { id: 'calendario', label: 'Calendário', icon: CalendarDays, group: 'Cronograma' },
  { id: 'frequencia-terceirizados', label: 'Frequência Terceirizados', icon: ClipboardList, group: 'Cronograma' },
  { id: 'frequencia-egressos', label: 'Frequência Egressos', icon: ClipboardCheck, group: 'Cronograma' },
  { id: 'abonos', label: 'Abonos', icon: Clock, group: 'Operações' },
  { id: 'missoes', label: 'Missões', icon: Briefcase, group: 'Operações' },
  { id: 'almoxarifado', label: 'Almoxarifado', icon: Package, group: 'Logística' },
  { id: 'servidores', label: 'Servidores', icon: Shield, group: 'Cadastros' },
  { id: 'terceirizados', label: 'Terceirizados', icon: UserCog, group: 'Cadastros' },
  { id: 'egressos', label: 'Egressos', icon: UserCheck, group: 'Cadastros' },
  { id: 'auxiliares', label: 'Tabelas Auxiliares', icon: FolderKanban, group: 'Cadastros' },
  { id: 'relatorios', label: 'Relatórios Gerais', icon: BarChart3, group: 'Análise' },
  { id: 'acesso', label: 'Controle de Acesso', icon: Users, group: 'Análise', adminOnly: true },
];

interface LayoutProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onRefresh: () => void;
  loading: boolean;
  children: React.ReactNode;
}

export function Layout({
  activeSection,
  onSelectSection,
  onRefresh,
  loading,
  children,
}: LayoutProps) {
  const { user, profile, isAdmin, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));
  const currentLabel = visibleItems.find((i) => i.id === activeSection)?.label || 'Painel Geral';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Gestor CEMAN
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Fechar menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group} className="space-y-1">
            <div className="px-3 pb-1 text-xs font-semibold text-slate-400">
              {group}
            </div>
            {visibleItems
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors text-left whitespace-nowrap ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2 shrink-0">
        <div className="text-xs font-medium text-slate-900 truncate">
          {profile?.displayName || user?.displayName || 'Operador'}
        </div>
        <div className="text-xs text-slate-500 truncate">
          {user?.email} · {isAdmin ? 'Administrador' : profile?.ativo ? 'Operador Ativo' : 'Pendente'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-[260px] shrink-0 no-print sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-[270px] max-w-[85vw] h-full z-10">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Gestor CEMAN</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto print-only-full">
          {children}
        </main>
      </div>
    </div>
  );
}
