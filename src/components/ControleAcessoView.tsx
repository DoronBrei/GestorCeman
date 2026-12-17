import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useTableSort } from '../lib/tableSort';
import { UserProfile } from '../types/ceman';
import { SectionHeader, SortableTh, StatusText } from './ui/Primitives';

export function ControleAcessoView() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const userAccessors = useMemo(
    () => ({
      displayName: (u: UserProfile) => u.displayName,
      email: (u: UserProfile) => u.email,
      role: (u: UserProfile) => (u.role === 'admin' ? 'Administrador' : 'Operador'),
      status: (u: UserProfile) => (u.ativo ? 'Ativo' : 'Pendente'),
    }),
    []
  );
  const userSort = useTableSort(users, userAccessors);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(100)));
      setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const toggleAtivo = async (u: UserProfile) => {
    try {
      await updateDoc(doc(db, 'users', u.id), {
        ativo: !u.ativo,
        updatedAt: serverTimestamp(),
      });
      await loadUsers();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.id}`);
    }
  };

  const toggleRole = async (u: UserProfile) => {
    try {
      await updateDoc(doc(db, 'users', u.id), {
        role: u.role === 'admin' ? 'operador' : 'admin',
        updatedAt: serverTimestamp(),
      });
      await loadUsers();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Controle de Acesso de Operadores"
        subtitle="Ative operadores autenticados para compartilhar a base operacional da unidade."
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <SortableTh
                  label="Operador"
                  sortKey="displayName"
                  sortConfig={userSort.sortConfig}
                  onSort={userSort.toggleSort}
                />
                <SortableTh
                  label="E-mail"
                  sortKey="email"
                  sortConfig={userSort.sortConfig}
                  onSort={userSort.toggleSort}
                />
                <SortableTh
                  label="Perfil"
                  sortKey="role"
                  sortConfig={userSort.sortConfig}
                  onSort={userSort.toggleSort}
                />
                <SortableTh
                  label="Status"
                  sortKey="status"
                  sortConfig={userSort.sortConfig}
                  onSort={userSort.toggleSort}
                />
                <th className="px-4 py-3 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    Carregando operadores...
                  </td>
                </tr>
              ) : (
                userSort.sortedItems.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">{u.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {u.role === 'admin' ? 'Administrador' : 'Operador'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText
                        label={u.ativo ? 'Ativo' : 'Pendente'}
                        tone={u.ativo ? 'success' : 'warning'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => toggleAtivo(u)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                      >
                        {u.ativo ? 'Desativar' : 'Ativar Acesso'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleRole(u)}
                        className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                      >
                        {u.role === 'admin' ? 'Tornar Operador' : 'Promover Admin'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
