import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
// The phone app carries its own copy of the server code, so Node's modules are replaced by src/phone/node.ts.
export default defineConfig(({ mode }) => ({
  plugins: [react()], build: { target: 'es2022' },
  resolve: { alias: mode === 'phone' ? [{ find: /^node:(crypto|fs|path|sqlite)$/, replacement: here('./src/phone/node.ts') }, { find: './phone/none.ts', replacement: here('./src/phone/backend.ts') }] : [] },
}))
