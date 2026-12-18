import { create } from 'zustand';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return preference;
}

export function applyTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}

interface AppState {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  ready: boolean;
  dbError: string | null;
  sidebarCollapsed: boolean;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  setReady: (ready: boolean) => void;
  setDbError: (msg: string | null) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean) => void;
}

function getInitialTheme(): ThemePreference {
  const saved = localStorage.getItem('central-rotina-theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  return 'system';
}

function getInitialSidebarCollapsed(): boolean {
  return localStorage.getItem('central-rotina-sidebar-collapsed') === '1';
}

const initialTheme = getInitialTheme();

export const useAppStore = create<AppState>((set, get) => ({
  theme: initialTheme,
  resolvedTheme: resolveTheme(initialTheme),
  ready: false,
  dbError: null,
  sidebarCollapsed: getInitialSidebarCollapsed(),
  setTheme: (theme) => {
    localStorage.setItem('central-rotina-theme', theme);
    const resolvedTheme = applyTheme(theme);
    set({ theme, resolvedTheme });
  },
  toggleTheme: () => {
    const next = get().resolvedTheme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },
  setReady: (ready) => set({ ready }),
  setDbError: (dbError) => set({ dbError }),
  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    localStorage.setItem('central-rotina-sidebar-collapsed', next ? '1' : '0');
    set({ sidebarCollapsed: next });
  },
  setSidebarCollapsed: (v) => {
    localStorage.setItem('central-rotina-sidebar-collapsed', v ? '1' : '0');
    set({ sidebarCollapsed: v });
  },
}));
