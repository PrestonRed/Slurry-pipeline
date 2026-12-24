import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '../styles/app.css'
import { Variant2SplitterTree } from '../variants/Variant2SplitterTree'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Variant2SplitterTree />
  </React.StrictMode>,
)
