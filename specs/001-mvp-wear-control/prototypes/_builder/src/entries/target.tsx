import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '../styles/app.css'
import { TargetPrototype } from '../variants/TargetPrototype'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <TargetPrototype />
  </React.StrictMode>,
)
