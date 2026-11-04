import { useMemo } from 'react';
import { useAppData } from '../context/AppDataContext';

export function useLookups() {
  const { datasets } = useAppData();
  return useMemo(
    () => ({
      product: new Map(datasets.products.map((p) => [p.id, p])),
      supplier: new Map(datasets.suppliers.map((s) => [s.id, s])),
      route: new Map(datasets.routes.map((r) => [r.id, r])),
      alert: new Map(datasets.alerts.map((a) => [a.id, a])),
    }),
    [datasets],
  );
}
