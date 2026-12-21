import { useCallback, useRef, useState } from 'react';

interface HistoryStore<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY = 50;

export function useHistory<T>(initialState: T) {
  const [history, setHistory] = useState<HistoryStore<T>>({
    past: [],
    present: initialState,
    future: [],
  });

  // Track last push timestamp for optional coalescing of rapid slider adjustments
  const lastCoalesceKeyRef = useRef<string | null>(null);
  const lastCoalesceTimeRef = useRef<number>(0);

  const setState = useCallback(
    (updater: T | ((prev: T) => T), options?: { record?: boolean; coalesceKey?: string }) => {
      const record = options?.record ?? true;
      const coalesceKey = options?.coalesceKey ?? null;

      setHistory((curr) => {
        const nextPresent =
          typeof updater === 'function' ? (updater as (prev: T) => T)(curr.present) : updater;

        if (Object.is(nextPresent, curr.present)) {
          return curr;
        }

        if (!record) {
          return {
            ...curr,
            present: nextPresent,
          };
        }

        const now = Date.now();
        const shouldCoalesce =
          coalesceKey !== null &&
          coalesceKey === lastCoalesceKeyRef.current &&
          now - lastCoalesceTimeRef.current < 600 &&
          curr.past.length > 0;

        lastCoalesceKeyRef.current = coalesceKey;
        lastCoalesceTimeRef.current = now;

        if (shouldCoalesce) {
          return {
            past: curr.past,
            present: nextPresent,
            future: [],
          };
        }

        const nextPast = [...curr.past, curr.present].slice(-MAX_HISTORY);
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    []
  );

  const commitSnapshot = useCallback((snapshotBeforeDrag: T) => {
    setHistory((curr) => {
      if (Object.is(snapshotBeforeDrag, curr.present)) {
        return curr;
      }
      lastCoalesceKeyRef.current = null;
      return {
        past: [...curr.past, snapshotBeforeDrag].slice(-MAX_HISTORY),
        present: curr.present,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    lastCoalesceKeyRef.current = null;
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const newPast = curr.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [curr.present, ...curr.future].slice(0, MAX_HISTORY),
      };
    });
  }, []);

  const redo = useCallback(() => {
    lastCoalesceKeyRef.current = null;
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      const newFuture = curr.future.slice(1);
      return {
        past: [...curr.past, curr.present].slice(-MAX_HISTORY),
        present: next,
        future: newFuture,
      };
    });
  }, []);

  return {
    state: history.present,
    setState,
    commitSnapshot,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
