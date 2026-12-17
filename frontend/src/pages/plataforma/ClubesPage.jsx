import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Plus, Search, X } from 'lucide-react'

import EstadoClub from '../../components/PlataformaPage/EstadoClub'
import {
  DIAS_SIN_USO,
  PLANES,
  haceCuanto,
  sinUso,
  useApiPlataforma,
  vencimientoPrueba,
} from '../../components/PlataformaPage/formato'
import Button2 from '../../components/ui/button-2'

const FILTROS = [
  { id: 'todos', label: 'Todos', cumple: () => true },
  { id: 'TRIAL', label: 'En prueba', cumple: (c) => c.estado_efectivo === 'TRIAL' },
  { id: 'ACTIVO', label: 'Activos', cumple: (c) => c.estado_efectivo === 'ACTIVO' },
  { id: 'baja', label: 'Vencidos o suspendidos', cumple: (c) => ['VENCIDO', 'SUSPENDIDO', 'INACTIVO'].includes(c.estado_efectivo) },
  { id: 'sinuso', label: `Sin uso (${DIAS_SIN_USO}+ días)`, cumple: (c) => ['TRIAL', 'ACTIVO'].includes(c.estado_efectivo) && sinUso(c) },
]

function ClubesPage() {
  const api = useApiPlataforma()
  const navigate = useNavigate()
  // Viene de la ficha después de eliminar un club.
  const eliminado = useLocation().state?.eliminado
  const [clubes, setClubes] = useState(null)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    api('/clubes').then(setClubes).catch((err) => setError(err.message))
  }, [api])

  const conteos = useMemo(
    () => Object.fromEntries(FILTROS.map((f) => [f.id, (clubes ?? []).filter(f.cumple).length])),
    [clubes],
  )

  const visibles = useMemo(() => {
    const { cumple } = FILTROS.find((f) => f.id === filtro)
    const termino = busqueda.trim().toLowerCase()
    return (clubes ?? []).filter(
      (c) =>
        cumple(c) &&
        (!termino ||
          c.nombre.toLowerCase().includes(termino) ||
          c.subdominio.includes(termino) ||
          (c.admin_email ?? '').toLowerCase().includes(termino)),
    )
  }, [clubes, filtro, busqueda])

  return (
    <div className="pl">
      <header className="pl-cabecera pl-cabecera-accion">
        <div>
          <h1 className="pl-titulo">Clubes</h1>
          <p className="pl-ayuda">Todos los clubes de la plataforma, su suscripción y cuánto usan el sistema.</p>
        </div>
        <Button2 className="btn2-primary" onClick={() => navigate('/clubes/nuevo')}>
          <Plus size={16} aria-hidden="true" />
          Nuevo club
        </Button2>
      </header>

      {eliminado && <p className="pl-ok" role="status">Se eliminó el club {eliminado}.</p>}
      {error && <p className="pl-error" role="alert">{error}</p>}

      <section className="pl-kpis" aria-label="Resumen">
        <Kpi label="Clubes" valor={conteos.todos} />
        <Kpi label="En prueba" valor={conteos.TRIAL} />
        <Kpi label="Activos" valor={conteos.ACTIVO} tono="verde" />
        <Kpi label="Vencidos o suspendidos" valor={conteos.baja} tono={conteos.baja ? 'rojo' : undefined} />
        <Kpi label={`Sin uso hace ${DIAS_SIN_USO}+ días`} valor={conteos.sinuso} tono={conteos.sinuso ? 'ambar' : undefined} />
      </section>

      <div className="pl-controles">
        <div className="pl-chips" role="group" aria-label="Filtrar clubes">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`pl-chip${filtro === f.id ? ' activo' : ''}`}
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
            >
              {f.label}
              <span className="pl-chip-numero pl-mono">{conteos[f.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <label className="pl-buscador">
          <Search size={16} aria-hidden="true" />
          <span className="pl-oculto">Buscar club</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, subdominio o email"
          />
          {busqueda && (
            <button type="button" className="pl-limpiar" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      <div className="pl-tabla-wrap">
        <table className="pl-tabla">
          <thead>
            <tr>
              <th>Club</th>
              <th className="pl-col-plan">Plan</th>
              <th className="pl-col-estado">Estado</th>
              <th>Administrador</th>
              <th className="pl-col-acceso">Último acceso</th>
              <th className="pl-col-num">Reservas 30 d</th>
              <th className="pl-col-num">Canchas</th>
            </tr>
          </thead>
          <tbody>
            {clubes === null && !error && (
              <tr><td colSpan={7} className="pl-vacio">Cargando clubes…</td></tr>
            )}
            {clubes !== null && visibles.length === 0 && (
              <tr><td colSpan={7} className="pl-vacio">
                {clubes.length === 0 ? 'Todavía no hay clubes. Creá el primero con "Nuevo club".' : 'Ningún club coincide con el filtro.'}
              </td></tr>
            )}
            {visibles.map((c) => {
              const vence = c.estado_efectivo === 'TRIAL' ? vencimientoPrueba(c) : null
              const alerta = ['TRIAL', 'ACTIVO'].includes(c.estado_efectivo) && sinUso(c)
              return (
                <tr key={c.id} className="pl-fila" onClick={() => navigate(`/clubes/${c.id}`)}>
                  <td>
                    <Link className="pl-club-nombre" to={`/clubes/${c.id}`} onClick={(e) => e.stopPropagation()}>
                      {c.nombre}
                    </Link>
                    <span className="pl-sub pl-mono">{c.subdominio}</span>
                  </td>
                  <td>{PLANES[c.plan] ?? c.plan}</td>
                  <td>
                    <EstadoClub estado={c.estado_efectivo} />
                    {vence && <span className="pl-sub">{vence}</span>}
                  </td>
                  <td>
                    <span className="pl-celda-texto">{c.admin_username ?? '—'}</span>
                    <span className="pl-sub">{c.admin_email}</span>
                  </td>
                  <td className={alerta ? 'pl-alerta' : ''}>{haceCuanto(c.ultimo_login_en)}</td>
                  <td className="pl-mono pl-num">{c.reservas_30d}</td>
                  <td className="pl-mono pl-num">{c.canchas}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Kpi({ label, valor, tono }) {
  return (
    <div className="pl-kpi">
      <span className="pl-kpi-label">{label}</span>
      <span className={`pl-kpi-valor pl-mono${tono ? ` pl-texto-${tono}` : ''}`}>{valor ?? '—'}</span>
    </div>
  )
}

export default ClubesPage
