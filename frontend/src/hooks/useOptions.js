import { useEffect, useState } from 'react';
import { metaService } from '../services/metaService';
import { getErrorMessage } from '../services/api';

/** Loads form option lists (departments, categories, conditions …) from the API. */
export function useOptions() {
  const [state, setState] = useState({ options: null, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    metaService
      .options()
      .then((options) => alive && setState({ options, loading: false, error: null }))
      .catch((err) => alive && setState({ options: null, loading: false, error: getErrorMessage(err) }));
    return () => { alive = false; };
  }, [attempt]);
  return { ...state, retry: () => { setState((s) => ({ ...s, loading: true })); setAttempt((a) => a + 1); } };
}
