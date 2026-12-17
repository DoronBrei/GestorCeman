import React from 'react';
import { ShieldCheck, LogIn, LockKeyhole } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginScreen() {
  const { signInWithGoogle, authError } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-emerald-700 text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gestor CEMAN</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Sistema operacional para controle de abonos (horas extras), missões de manutenção e
            capina/limpeza, equipe de egressos, encarregados e almoxarifado.
          </p>
        </div>

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex items-start gap-3 text-xs text-slate-600">
            <LockKeyhole className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              Acesso restrito a operadores autenticados com conta institucional ou autorizada pela
              administração.
            </span>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={signInWithGoogle}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            Entrar com Conta Google
          </button>
        </div>
      </div>
    </div>
  );
}
