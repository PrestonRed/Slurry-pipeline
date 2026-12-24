import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '@/shared/styles/app.css'
import { App } from '@/app/App'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
