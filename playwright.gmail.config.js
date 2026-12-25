import config from './playwright.config.mjs';

if (process.env.LOCAL_SUPABASE_KEY) throw Error('Run the Gmail browser simulation separately from the stack');
export default {
  ...config,
  metadata: { gmail: true },
  webServer: {
    ...config.webServer,
    env: {
      ...config.webServer.env,
      VITE_EMAIL_DELIVERY: 'gmail',
      VITE_GOOGLE_CLIENT_ID: 'offline-test.apps.googleusercontent.com',
    },
  },
};
