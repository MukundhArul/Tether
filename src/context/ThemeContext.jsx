import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const ThemeContext = createContext();

const FONT_STACKS = {
  inter: "'Inter Variable', system-ui, sans-serif",
  spaceGrotesk: "'Space Grotesk Variable', system-ui, sans-serif",
  lora: "'Lora Variable', Georgia, Cambria, serif",
  geistMono: "'Geist Mono Variable', ui-monospace, SFMono-Regular, monospace",
  geist: "'Geist Variable', system-ui, sans-serif",
};

const FONT_ALIASES = {
  dmSans: 'spaceGrotesk',
  jakarta: 'spaceGrotesk',
  satoshi: 'spaceGrotesk',
};

const normalizeFont = (value) => {
  const mapped = FONT_ALIASES[value] || value;
  return FONT_STACKS[mapped] ? mapped : 'inter';
};

const PALETTES = {
  blue: {
    '--primary-50': '214 100% 97%',
    '--primary-100': '214 95% 93%',
    '--primary-200': '213 97% 87%',
    '--primary-300': '212 96% 78%',
    '--primary-400': '213 94% 68%',
    '--primary-500': '217 91% 60%',
    '--primary-600': '221 83% 53%',
    '--primary-700': '224 76% 48%',
    '--primary-800': '226 71% 40%',
    '--primary-900': '224 64% 33%',
    '--primary-foreground': '210 40% 98%',
  },
  indigo: {
    '--primary-50': '226 100% 97%',
    '--primary-100': '226 100% 94%',
    '--primary-200': '228 96% 89%',
    '--primary-300': '230 94% 82%',
    '--primary-400': '234 89% 74%',
    '--primary-500': '250 86% 65%',
    '--primary-600': '251 75% 56%',
    '--primary-700': '250 64% 49%',
    '--primary-800': '244 55% 41%',
    '--primary-900': '242 47% 34%',
    '--primary-foreground': '210 40% 98%',
  },
  green: {
    '--primary-50': '152 81% 96%',
    '--primary-100': '149 80% 90%',
    '--primary-200': '152 76% 80%',
    '--primary-300': '156 72% 67%',
    '--primary-400': '158 64% 52%',
    '--primary-500': '167 70% 33%',
    '--primary-600': '168 76% 24%',
    '--primary-700': '169 72% 19%',
    '--primary-800': '163 88% 20%',
    '--primary-900': '164 86% 16%',
    '--primary-foreground': '210 40% 98%',
  },
  red: {
    '--primary-50': '356 100% 97%',
    '--primary-100': '356 100% 94%',
    '--primary-200': '353 96% 89%',
    '--primary-300': '353 96% 82%',
    '--primary-400': '351 95% 71%',
    '--primary-500': '350 89% 60%',
    '--primary-600': '347 77% 50%',
    '--primary-700': '345 83% 41%',
    '--primary-800': '343 80% 35%',
    '--primary-900': '342 75% 30%',
    '--primary-foreground': '210 40% 98%',
  },
};

const DEFAULT_NOTIFICATIONS = {
  newLead: true,
  leadAssigned: true,
  dealClosed: true,
};

const DEFAULT_LEAD_SETTINGS = {
  autoAssign: true,
  leadScoring: true,
  monthlyTarget: 100000,
};

function readStorage(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const [color, setColor] = useState(() => readStorage('tether-color', readStorage('driveflow-color', 'green')));
  const [font, setFont] = useState(() => normalizeFont(readStorage('tether-font', readStorage('driveflow-font', 'geist'))));
  const [themeMode, setThemeMode] = useState(() => readStorage('tether-theme-mode', window.matchMedia?.('(max-width: 639px)')?.matches ? 'dark' : 'light'));
  const [compactMode, setCompactMode] = useState(() => readStorage('tether-compact', 'false') === 'true');
  const [rowsPerPage, setRowsPerPage] = useState(() => readStorage('tether-rows-per-page', '10'));
  const [notificationPrefs, setNotificationPrefs] = useState(() =>
    readJsonStorage('tether-notifications', DEFAULT_NOTIFICATIONS)
  );
  const [leadPrefs, setLeadPrefs] = useState(() =>
    readJsonStorage('tether-lead-settings', DEFAULT_LEAD_SETTINGS)
  );

  // Hydrate saved preferences from profile.settings if available
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return;

    let active = true;
    supabase
      .from('profiles')
      .select('settings')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error || !data?.settings || typeof data.settings !== 'object') return;
        const s = data.settings;
        if (s.color && PALETTES[s.color]) setColor(s.color);
        if (s.font) setFont(normalizeFont(s.font));
        if (['light', 'dark', 'system'].includes(s.themeMode)) setThemeMode(s.themeMode);
        if (typeof s.compactMode === 'boolean') setCompactMode(s.compactMode);
        if (s.rowsPerPage) setRowsPerPage(String(s.rowsPerPage));
        if (s.notificationPrefs) setNotificationPrefs((prev) => ({ ...prev, ...s.notificationPrefs }));
        if (s.leadPrefs) setLeadPrefs((prev) => ({ ...prev, ...s.leadPrefs }));
      })
      .catch(() => {
        // Gracefully ignore if profiles.settings column is not migrated yet
      });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    const root = document.documentElement;
    try {
      localStorage.setItem('tether-color', color);
      localStorage.setItem('tether-font', font);
      localStorage.setItem('tether-theme-mode', themeMode);
      localStorage.setItem('tether-compact', String(compactMode));
      localStorage.setItem('tether-rows-per-page', String(rowsPerPage));
      localStorage.setItem('tether-notifications', JSON.stringify(notificationPrefs));
      localStorage.setItem('tether-lead-settings', JSON.stringify(leadPrefs));
    } catch {
      // Ignore storage errors
    }

    const chosen = PALETTES[color] || PALETTES.blue;
    Object.entries(chosen).forEach(([k, v]) => root.style.setProperty(k, v));
    const fontStack = FONT_STACKS[font] || FONT_STACKS.inter;
    root.style.setProperty('--app-font-family', fontStack);
    root.style.fontFamily = fontStack;
    if (document.body) {
      document.body.style.fontFamily = fontStack;
    }

    const applyDark = (isDark) => {
      root.classList.toggle('dark', isDark);
    };

    if (themeMode === 'system') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      applyDark(mql.matches);
      const handler = (e) => applyDark(e.matches);
      mql.addEventListener('change', handler);
      return () => mql.removeEventListener('change', handler);
    }

    applyDark(themeMode === 'dark');
    return undefined;
  }, [color, font, themeMode, compactMode, rowsPerPage, notificationPrefs, leadPrefs]);

  const pendingSave = React.useRef(Promise.resolve());
  const saveRemotePreferences = async (overrides = {}) => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return;
    const payload = {
      color: overrides.color ?? color,
      font: overrides.font ?? font,
      themeMode: overrides.themeMode ?? themeMode,
      compactMode: overrides.compactMode ?? compactMode,
      rowsPerPage: overrides.rowsPerPage ?? rowsPerPage,
      notificationPrefs: overrides.notificationPrefs ?? notificationPrefs,
      leadPrefs: overrides.leadPrefs ?? leadPrefs,
    };

    pendingSave.current = pendingSave.current.then(async () => {
      const {error} = await supabase.from('profiles').update({settings:payload}).eq('id',user.id).select('id').single();
      return !error;
    }).catch(()=>false);
    return pendingSave.current;
  };

  const toggleThemeMode = () => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      saveRemotePreferences({ themeMode: next });
      return next;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        color,
        setColor,
        font,
        setFont,
        themeMode,
        setThemeMode,
        toggleThemeMode,
        compactMode,
        setCompactMode,
        rowsPerPage,
        setRowsPerPage,
        notificationPrefs,
        setNotificationPrefs,
        leadPrefs,
        setLeadPrefs,
        saveRemotePreferences,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
