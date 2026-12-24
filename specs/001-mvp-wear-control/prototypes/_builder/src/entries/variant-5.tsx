import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '../styles/app.css'
import { Variant5WorkspaceHub } from '../variants/Variant5WorkspaceHub'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Variant5WorkspaceHub />
  </React.StrictMode>,
)
