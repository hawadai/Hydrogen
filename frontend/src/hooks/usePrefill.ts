import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Consumes a value handed over by the dashboard's quick scan, once. */
export function usePrefill(apply: (value: string) => void) {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const value = (location.state as { value?: string } | null)?.value;
    if (!value) return;
    apply(value);
    navigate(location.pathname, { replace: true, state: null });
    // Only a fresh navigation should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
}
