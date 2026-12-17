import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Star, X } from 'lucide-react';
import { SortConfig } from '../../lib/tableSort';

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
      <div className="space-y-1 min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div
        className={`w-full ${maxWidth} bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <h2 className="text-base font-semibold text-slate-900 truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function StarRating({
  value,
  onChange,
  readOnly = false,
}: {
  value: number;
  onChange?: (rating: number) => void;
  readOnly?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={`Avaliação ${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        return (
          <button
            key={star}
            type="button"
            disabled={readOnly}
            onClick={() => onChange && onChange(star)}
            className={`p-0.5 transition-transform ${
              readOnly ? 'cursor-default' : 'hover:scale-110 cursor-pointer'
            }`}
            aria-label={`${star} estrela${star > 1 ? 's' : ''}`}
          >
            <Star
              className={`w-4 h-4 ${
                filled ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        );
      })}
      <span className="ml-1 text-xs font-mono text-slate-600 tabular-nums">{value}/5</span>
    </div>
  );
}

export function StatusText({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const toneClass =
    tone === 'success'
      ? 'text-emerald-700'
      : tone === 'warning'
      ? 'text-amber-700'
      : tone === 'danger'
      ? 'text-rose-700'
      : 'text-slate-600';
  return <span className={`text-xs font-semibold ${toneClass}`}>{label}</span>;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onAction}
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function SortableTh<K extends string>({
  label,
  sortKey,
  sortConfig,
  onSort,
  align = 'left',
  className = 'px-4 py-3',
}: {
  label: string;
  sortKey: K;
  sortConfig: SortConfig<K> | null;
  onSort: (key: K) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const isActive = sortConfig?.key === sortKey;
  const direction = isActive ? sortConfig.direction : null;
  return (
    <th
      className={`${className} font-medium select-none ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 hover:text-slate-900 transition-colors cursor-pointer ${
          align === 'right' ? 'flex-row-reverse ml-auto' : ''
        } ${isActive ? 'text-emerald-800 font-semibold' : ''}`}
      >
        <span>{label}</span>
        {direction === 'asc' ? (
          <ArrowUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        ) : direction === 'desc' ? (
          <ArrowDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        ) : (
          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
        )}
      </button>
    </th>
  );
}
