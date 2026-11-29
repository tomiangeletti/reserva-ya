import { NavLink } from 'react-router-dom'
import { Building2, LogOut, Plus } from 'lucide-react'

import Button2 from '../ui/button-2'

const LINKS = [
  { to: '/', label: 'Clubes', icon: Building2, end: true },
  { to: '/clubes/nuevo', label: 'Nuevo club', icon: Plus },
]

/** Sidebar del panel interno; reutiliza los estilos del sidebar del admin. */
function PlataformaSidebar({ usuario, onLogout }) {
  return (
    <aside className="admin-sidebar">
      <div className="sidebar-brand">
        <img className="sidebar-mark" src="/favicon-ry.svg" alt="" />
        <div className="sidebar-brand-info">
          <span className="sidebar-name">Reservas ya</span>
          <span className="sidebar-rol">Panel de la plataforma</span>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Panel de la plataforma">
        <div className="sidebar-grupo">
          <p className="sidebar-grupo-titulo" id="pl-sidebar-gestion">Gestión</p>
          <ul className="sidebar-lista" aria-labelledby="pl-sidebar-gestion">
            {LINKS.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
                  <Icon className="sidebar-icono" size={16} strokeWidth={2} aria-hidden="true" />
                  <span className="sidebar-link-texto">{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="sidebar-pie">
        {usuario && <p className="pl-sidebar-usuario">{usuario.nombre}<span>{usuario.email}</span></p>}
        <Button2 className="sidebar-logout btn2-peligro" onClick={onLogout}>
          <span className="sidebar-logout-texto">Cerrar sesión</span>
          <LogOut className="sidebar-logout-icono" size={16} strokeWidth={2} aria-hidden="true" />
        </Button2>
      </div>
    </aside>
  )
}

export default PlataformaSidebar
