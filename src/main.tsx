import './phone/none.ts'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-ext-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-ext-500.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { SHEET, SheetApp } from './sheet.tsx'
import './tips.ts'
import './styles.css'

createRoot(document.getElementById('root')!).render(SHEET ? <SheetApp at={SHEET} /> : <App />)
