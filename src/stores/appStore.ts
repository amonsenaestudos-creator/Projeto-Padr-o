import { create } from 'zustand';

interface AppState {
  theme: 'dark' | 'light';
  ready: boolean;
  dbError: string | null;
  sidebarCollapsed: boolean;
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  setReady: (ready: boolean) => void;
  setDbError: (msg: string | null) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (v: boolean) => void;
}

function getInitialTheme(): 'dark' | 'light' {
  const saved = localStorage.getItem('central-rotina-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'dark';
}

function getInitialSidebarCollapsed(): boolean {
  return localStorage.getItem('central-rotina-sidebar-collapsed') === '1';
}

export const useAppStore = create<AppState>((set, get) => ({
  theme: getInitialTheme(),
  ready: false,
  dbError: null,
  sidebarCollapsed: getInitialSidebarCollapsed(),
  setTheme: (theme) => {
    localStorage.setItem('central-rotina-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    set({ theme });
  },
  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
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
