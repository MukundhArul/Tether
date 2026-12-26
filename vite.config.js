import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'url'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'production-site-ownership',
    apply: 'build',
    generateBundle() {
      // Never publish this Search Console proof on self-hosted copies.
      if (process.env.VERCEL_PROJECT_PRODUCTION_URL !== 'tether-crm.vercel.app' ||
          process.env.VERCEL_ENV !== 'production') return
      const fileName = 'googleb853eb35dd340340.html'
      this.emitFile({ type: 'asset', fileName, source: 'google-site-verification: ' + fileName })
    },
  }],
  test: {
    include: ['src/**/*.test.{js,jsx}'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;

          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react-vendor';
          if (id.includes('react-router')) return 'router-vendor';
          if (id.includes('recharts')) return 'charts-vendor';
          if (id.includes('framer-motion')) return 'motion-vendor';
          if (id.includes('@supabase/supabase-js')) return 'supabase-vendor';
          if (id.includes('react-hook-form') || id.includes('@hookform/resolvers') || id.includes('zod')) return 'forms-vendor';
        },
      },
    },
  },
})
