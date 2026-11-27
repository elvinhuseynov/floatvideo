import { useCallback, useEffect, useMemo, useState } from 'react';
import { createSettingsRepository } from '../core/storage/extensionSettings';
import type { Settings } from '../core/storage/settings';

/** Live settings for extension pages, kept in sync across popup/options/tabs. */
export function useSettings() {
  const repo = useMemo(() => createSettingsRepository(), []);
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let cancelled = false;
    void repo.get().then((s) => {
      if (!cancelled) setSettings(s);
    });
    const unsubscribe = repo.subscribe(setSettings);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [repo]);

  const update = useCallback(
    async (mutate: (current: Settings) => Settings) => {
      const next = await repo.update(mutate);
      setSettings(next);
      return next;
    },
    [repo],
  );

  const reset = useCallback(async () => {
    const next = await repo.reset();
    setSettings(next);
    return next;
  }, [repo]);

  return { settings, update, reset };
}
