import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Evaluator/host conventions: HOST and PORT for the dev server, and the API URL under
// VITE_API_BASE_URL, REACT_APP_API_BASE_URL or API_BASE_URL (first one set wins).
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const api = env.VITE_API_BASE_URL || env.REACT_APP_API_BASE_URL || env.API_BASE_URL || 'http://127.0.0.1:8000'
  const host = env.HOST || '127.0.0.1'
  const port = Number(env.PORT) || 5173
  return {
    plugins: [react()],
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(api.replace(/\/+$/, '')) },
    server: { host, port, strictPort: true },
    preview: { host, port, strictPort: true },
  }
})
