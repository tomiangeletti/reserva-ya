import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { AuthProvider } from '../../api/auth'
import ClubDetallePage from './ClubDetallePage'
import ClubesPage from './ClubesPage'
import NuevoClubPage from './NuevoClubPage'
import PlataformaLayout from './PlataformaLayout'
import PlataformaLoginPage from './PlataformaLoginPage'

/**
 * App del panel interno (subdominio "panel"). Es independiente de la app de
 * los clubes: no usa ClubProvider y su sesión se guarda en el origen del
 * panel, así que no se mezcla con la de ningún club.
 */
function PlataformaApp() {
  useEffect(() => {
    document.title = 'Panel de la plataforma — Reservas ya'
  }, [])

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<PlataformaLoginPage />} />
          <Route path="/" element={<PlataformaLayout />}>
            <Route index element={<ClubesPage />} />
            <Route path="clubes/nuevo" element={<NuevoClubPage />} />
            <Route path="clubes/:id" element={<ClubDetallePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default PlataformaApp
