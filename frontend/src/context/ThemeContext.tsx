import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ColorThemeId, ThemePreference } from '../types';
import { useAuth } from './AuthContext';
import { DEFAULT_COLOR_THEME, isValidColorTheme } from '../themes/presets';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  colorTheme: ColorThemeId;
  setTheme: (theme: ThemePreference) => void;
  setColorTheme: (colorTheme: ColorThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const LAST_USER_KEY = 'pointfex_theme_last_user';

function appearanceStorageKey(userId: number | null): string {
  return userId !== null
    ? `pointfex_appearance_u_${userId}`
    : 'pointfex_appearance_guest';
}

function paletteStorageKey(userId: number | null): string {
  return userId !== null
    ? `pointfex_palette_u_${userId}`
    : 'pointfex_palette_guest';
}

function readStoredAppearance(userId: number | null): ThemePreference {
  try {
    const raw = localStorage.getItem(appearanceStorageKey(userId));
    if (raw === 'LIGHT' || raw === 'DARK' || raw === 'SYSTEM') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'SYSTEM';
}

function readStoredColorTheme(userId: number | null): ColorThemeId {
  try {
    const raw = localStorage.getItem(paletteStorageKey(userId));
    if (isValidColorTheme(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COLOR_THEME;
}

function getSystemIsDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveTheme(
  theme: ThemePreference,
  systemDark: boolean,
): 'light' | 'dark' {
  if (theme === 'DARK') return 'dark';
  if (theme === 'LIGHT') return 'light';
  return systemDark ? 'dark' : 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const activeUserId = user?.id ?? null;

  const [theme, setThemeState] = useState<ThemePreference>(() =>
    readStoredAppearance(activeUserId),
  );
  const [colorTheme, setColorThemeState] = useState<ColorThemeId>(() =>
    readStoredColorTheme(activeUserId),
  );
  const [systemIsDark, setSystemIsDark] = useState<boolean>(() =>
    getSystemIsDark(),
  );

  // Sync preferences cleanly whenever active authenticated user changes
  useEffect(() => {
    try {
      if (activeUserId !== null) {
        localStorage.setItem(LAST_USER_KEY, String(activeUserId));
      } else {
        localStorage.removeItem(LAST_USER_KEY);
      }
    } catch {
      // ignore storage errors
    }
    setThemeState(readStoredAppearance(activeUserId));
    setColorThemeState(readStoredColorTheme(activeUserId));
  }, [activeUserId]);

  const resolvedTheme = resolveTheme(theme, systemIsDark);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-color-theme', colorTheme);
  }, [resolvedTheme, colorTheme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      setSystemIsDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const setTheme = useCallback(
    (nextTheme: ThemePreference) => {
      setThemeState(nextTheme);
      try {
        localStorage.setItem(appearanceStorageKey(activeUserId), nextTheme);
      } catch {
        // ignore storage errors
      }
    },
    [activeUserId],
  );

  const setColorTheme = useCallback(
    (nextColorTheme: ColorThemeId) => {
      setColorThemeState(nextColorTheme);
      try {
        localStorage.setItem(paletteStorageKey(activeUserId), nextColorTheme);
      } catch {
        // ignore storage errors
      }
    },
    [activeUserId],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      colorTheme,
      setTheme,
      setColorTheme,
    }),
    [theme, resolvedTheme, colorTheme, setTheme, setColorTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside a ThemeProvider');
  }
  return ctx;
}
