import { useCallback, useEffect, useRef, useState } from 'react';

type SearchKind = 'list' | 'text' | 'image';

export function useShelterSearchRequest() {
  const activeRequest = useRef<AbortController | null>(null);
  const [request, setRequest] = useState<{ kind: SearchKind; pending: boolean }>({ kind: 'list', pending: false });
  const loading = request.pending;
  const textSearchLoading = request.kind === 'text' && loading;
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [textSearchError, setTextSearchError] = useState<string | null>(null);

  const beginRequest = useCallback((kind: SearchKind) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setRequest({ kind, pending: true });
    setFailedPage(null);
    setTextSearchError(null);
    return controller.signal;
  }, []);

  const finishRequest = useCallback((signal: AbortSignal) => {
    if (signal.aborted) return;
    activeRequest.current = null;
    setRequest((current) => ({ ...current, pending: false }));
  }, []);

  useEffect(() => () => activeRequest.current?.abort(), []);

  return {
    activeRequest, request, loading, textSearchLoading, failedPage, setFailedPage,
    textSearchError, setTextSearchError, beginRequest, finishRequest,
  };
}
