import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '../styles/app.css'
import { Variant1MatrixDrawer } from '../variants/Variant1MatrixDrawer'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Variant1MatrixDrawer />
  </React.StrictMode>,
)
