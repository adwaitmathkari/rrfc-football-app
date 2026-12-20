import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { api } from '../api/endpoints';
import type { Tasks } from '../api/types';
import { useLoad } from '../hooks/useLoad';
import { isAdmin } from '../utils/roles';
import { useAuth } from './AuthContext';

interface AdminTasksValue {
  tasks: Tasks | null;
  error: string | null;
  loading: boolean;
  /** Things this admin still has to do: shown in red on the Admin tab */
  count: number;
  reload: () => Promise<void>;
}

const AdminTasksContext = createContext<AdminTasksValue | null>(null);
const noTasks = (): Promise<Tasks | null> => Promise.resolve(null);

/** The admin's to-dos, shared by the tab bar (count) and the Admin page (cards). Loads nothing for members. */
export function AdminTasksProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad<Tasks | null>(isAdmin(user) ? api.tasks : noTasks);
  const value = useMemo(
    () => ({
      tasks: data ?? null,
      error,
      loading,
      count: (data?.players.length ?? 0) + (data?.turfs.length ?? 0),
      reload,
    }),
    [data, error, loading, reload],
  );
  return <AdminTasksContext.Provider value={value}>{children}</AdminTasksContext.Provider>;
}

export function useAdminTasks(): AdminTasksValue {
  const ctx = useContext(AdminTasksContext);
  if (!ctx) throw new Error('useAdminTasks must be used inside AdminTasksProvider');
  return ctx;
}
