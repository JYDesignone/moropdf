import { useCallback, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function useHistory<T>(initialPresent: T) {
  const [state, setState] = useState<HistoryState<T>>({
    past: [],
    present: initialPresent,
    future: [],
  });

  const pushState = useCallback((nextOrUpdater: T | ((prev: T) => T)) => {
    setState((curr) => {
      const nextPresent =
        typeof nextOrUpdater === 'function'
          ? (nextOrUpdater as (prev: T) => T)(curr.present)
          : nextOrUpdater;

      if (nextPresent === curr.present) return curr;

      // Limite razonable de historial para mantener bajo consumo en dispositivos móviles
      const nextPast = [...curr.past, curr.present].slice(-80);
      return {
        past: nextPast,
        present: nextPresent,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    setState((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const newPast = curr.past.slice(0, curr.past.length - 1);
      return {
        past: newPast,
        present: previous,
        future: [curr.present, ...curr.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      const newFuture = curr.future.slice(1);
      return {
        past: [...curr.past, curr.present],
        present: next,
        future: newFuture,
      };
    });
  }, []);

  const reset = useCallback((nextInitial: T) => {
    setState({
      past: [],
      present: nextInitial,
      future: [],
    });
  }, []);

  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    pushState,
    undo,
    redo,
    reset,
  };
}
