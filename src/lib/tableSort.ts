import { useCallback, useMemo, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface SortConfig<K extends string = string> {
  key: K;
  direction: SortDirection;
}

export function compareSortValues(a: unknown, b: unknown): number {
  const isEmptyA = a === null || a === undefined || a === '';
  const isEmptyB = b === null || b === undefined || b === '';
  if (isEmptyA && isEmptyB) return 0;
  if (isEmptyA) return 1;
  if (isEmptyB) return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return 0;
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    return a - b;
  }

  if (typeof a === 'boolean' && typeof b === 'boolean') {
    if (a === b) return 0;
    return a ? -1 : 1;
  }

  return String(a).localeCompare(String(b), 'pt-BR', {
    numeric: true,
    sensitivity: 'base',
  });
}

export function useTableSort<T, K extends string>(
  items: T[],
  accessors: Record<K, (item: T) => unknown>,
  initialSort: SortConfig<NoInfer<K>> | null = null
) {
  const [sortConfig, setSortConfig] = useState<SortConfig<K> | null>(initialSort);

  const toggleSort = useCallback((key: K) => {
    setSortConfig((prev) => {
      if (prev && prev.key === key) {
        return {
          key,
          direction: prev.direction === 'asc' ? 'desc' : 'asc',
        };
      }
      return { key, direction: 'asc' };
    });
  }, []);

  const sortedItems = useMemo(() => {
    if (!sortConfig) return items;
    const accessor = accessors[sortConfig.key];
    if (!accessor) return items;

    const factor = sortConfig.direction === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => {
      const valA = accessor(a);
      const valB = accessor(b);
      const emptyA = valA === null || valA === undefined || valA === '';
      const emptyB = valB === null || valB === undefined || valB === '';
      if (emptyA && emptyB) return 0;
      if (emptyA) return 1;
      if (emptyB) return -1;
      return compareSortValues(valA, valB) * factor;
    });
  }, [items, accessors, sortConfig]);

  return {
    sortedItems,
    sortConfig,
    toggleSort,
    requestSort: toggleSort,
    setSortConfig,
  };
}
