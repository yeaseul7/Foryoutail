import { useCallback, useEffect, useRef, useState } from 'react';

export function useFilePreview() {
  const currentUrl = useRef<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const showFile = useCallback((file: File | null) => {
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = file ? URL.createObjectURL(file) : null;
    setPreviewUrl(currentUrl.current);
  }, []);

  useEffect(() => () => {
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
  }, []);
  return { previewUrl, showFile };
}
