import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import type { PublicUser } from '../api/types';
import { errorMessage } from '../utils/format';
import { motmCounts, recentForm } from '../utils/form';
import { goalCounts } from '../utils/live';

/** Loads data on mount. Pass a stable function (module-level or useCallback). */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await load());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, error, loading, reload };
}

/** All users, plus quick id lookups for polls and games. */
export function useUsers() {
  const { data, error, loading, reload } = useLoad(api.users);
  const users = useMemo(() => data ?? [], [data]);
  const byId = useMemo(() => new Map<string, PublicUser>(users.map((u) => [u.id, u])), [users]);
  const nameOf = useCallback((id: string) => byId.get(id)?.name ?? 'Unknown player', [byId]);
  const userOf = useCallback((id: string) => byId.get(id), [byId]);
  return { users, nameOf, userOf, error, loading, reload };
}

// Past games plus any game still on that already has a score (live scoring), so goals and results count straight away
const loadPastGames = () =>
  Promise.all([api.games('past'), api.games('upcoming')]).then(([past, upcoming]) => [...upcoming.filter((g) => g.score), ...past]);

/** Worked out from past games: every player's last 5 results (W/D/L, oldest first), Man of the Match awards and goals. */
export function usePastGameStats() {
  const { data } = useLoad(loadPastGames);
  return useMemo(() => ({ form: recentForm(data ?? []), motm: motmCounts(data ?? []), goals: goalCounts(data ?? []) }), [data]);
}
