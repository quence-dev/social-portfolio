import { useEffect, useState } from 'react';
import type { Catalog } from './types';

export function useSheetSave(catalog: Catalog, onSaved: (message: string) => void) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function clearError() {
    setError('');
  }

  async function submit(draft: Record<string, unknown>, label: string) {
    if (!catalog.destination || saving) return;
    const started = performance.now();
    setSaving(true);
    clearError();
    try {
      const response = await fetch('/posts', {
        method: 'POST',
        headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...draft, confirmed: true, destination: catalog.destination, headers: catalog.headers,
        }),
      });
      const result = await response.json() as { saved?: boolean; error?: string };
      if (response.ok && result.saved) {
        const seconds = ((performance.now() - started) / 1000).toFixed(1);
        onSaved(`${label} in ${seconds}s.`);
      } else setError(result.error ?? 'Check Posts before retrying.');
    } catch {
      setError('Connection lost. Check Posts and refresh before retrying.');
    } finally {
      setSaving(false);
    }
  }

  return { saving, error, clearError, submit };
}

export function SaveProgress() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - start) / 1000));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return seconds >= 3 && <small>
    Waiting for Google Sheets · {seconds}s. Keep this window open.
  </small>;
}
