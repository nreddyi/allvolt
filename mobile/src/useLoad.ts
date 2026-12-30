import { useCallback, useEffect, useRef, useState } from "react";

/** Runs a request, and ignores its answer if a newer one has started. */
export function useLoad<T>(run: () => Promise<T>) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const turn = useRef(0);
  const load = useCallback(() => {
    const mine = ++turn.current;
    set({ loading: true });
    run().then(
      (data) => mine === turn.current && set({ data, loading: false }),
      (e) => mine === turn.current && set({ error: e instanceof Error ? e.message : "Something went wrong.", loading: false }),
    );
  }, [run]);
  useEffect(() => {
    load();
    return () => { turn.current++; };
  }, [load]);
  return { ...state, reload: load };
}
