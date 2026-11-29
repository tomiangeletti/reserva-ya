import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../../api/auth'
import PlataformaSidebar from '../../components/PlataformaPage/PlataformaSidebar'
import { useApiPlataforma } from '../../components/PlataformaPage/formato'
import '../admin/AdminLayout.css'
import './Plataforma.css'

function PlataformaLayout() {
  const { isAuthenticated, logout } = useAuth()
  const api = useApiPlataforma()
  const [usuario, setUsuario] = useState(null)

  useEffect(() => {
    if (!isAuthenticated) return
    api('/auth/me').then(setUsuario).catch(() => {})
  }, [isAuthenticated, api])

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="admin-shell">
      <PlataformaSidebar usuario={usuario} onLogout={logout} />
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  )
}

export default PlataformaLayout
