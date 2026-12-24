import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import './styles.css'
import { V2PrototypeApp } from './V2PrototypeApp'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <V2PrototypeApp />
  </React.StrictMode>,
)
