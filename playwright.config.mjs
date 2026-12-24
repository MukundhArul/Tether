import { defineConfig } from '@playwright/test';

const real = Boolean(process.env.LOCAL_SUPABASE_KEY);
const url = 'http://127.0.0.1:4187';
export default defineConfig({
  testDir: 'tests/browser',
  workers: 1,
  timeout: real ? 150000 : 60000,
  use: {
    baseURL: url,
    actionTimeout: 15000,
    viewport: { width: 1440, height: 960 },
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    reducedMotion: 'reduce',
    trace: real ? 'off' : 'retain-on-failure',
  },
  webServer: {
    command: real
      ? 'npm run build -- --outDir release/preview && npm run preview -- --outDir release/preview --host 127.0.0.1 --port 4187 --strictPort'
      : 'npm run dev -- --host 127.0.0.1 --port 4187 --strictPort',
    url,
    reuseExistingServer: false,
    env: {
      VITE_SUPABASE_URL: real ? (process.env.TETHER_WSL ? 'http://127.0.0.1:14321' : 'http://127.0.0.1:54321') : 'http://127.0.0.1:54329',
      VITE_SUPABASE_ANON_KEY: process.env.LOCAL_SUPABASE_KEY || 'fixture',
      VITE_EMAIL_DELIVERY: 'log',
    },
  },
});
