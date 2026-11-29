import { useCallback, useEffect, useState } from 'react'

import { apiFetch } from '../../api/client'
import { useClub } from '../../api/club'
import ReservasControls from '../../components/ReservasPage/ReservasControls'
import ReservasTable from '../../components/ReservasPage/ReservasTable'
import { useAhora } from '../../utils/tiempo'
import './ReservasPage.css'

const ESPERA_BUSQUEDA_MS = 300

const VACIOS = {
  hoy: 'No hay reservas para hoy.',
  proximas: 'No hay reservas próximas.',
  todas: 'Todavía no hay reservas.',
}

function coincideEstado(reserva, estado) {
  if (estado === 'todos') return true
  if (estado === 'cerradas') return reserva.estado === 'CANCELADA' || reserva.estado === 'EXPIRADA'
  return reserva.estado === estado
}

function ReservasPage() {
  const club = useClub()
  const ahora = useAhora(1000)
  const [filtro, setFiltro] = useState('proximas')
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState('todos')
  const [reservas, setReservas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const cargar = useCallback(async (periodo, texto) => {
    const params = new URLSearchParams({ filtro: periodo })
    if (texto.trim()) params.set('busqueda', texto.trim())
    const datos = await apiFetch(`/reservas?${params.toString()}`)
    setReservas(datos)
    setError('')
  }, [])

  // Recarga al cambiar el período o al terminar de escribir en el buscador.
  useEffect(() => {
    let activo = true
    const id = setTimeout(() => {
      cargar(filtro, busqueda)
        .catch((e) => { if (activo) setError(e.message) })
        .finally(() => { if (activo) setCargando(false) })
    }, busqueda ? ESPERA_BUSQUEDA_MS : 0)
    return () => {
      activo = false
      clearTimeout(id)
    }
  }, [cargar, filtro, busqueda])

  function cambiarFiltro(nuevo) {
    if (nuevo === filtro) return
    setCargando(true)
    setFiltro(nuevo)
  }

  async function accion(id, nombre) {
    setOcupado(true)
    setError('')
    try {
      await apiFetch(`/reservas/${id}/${nombre}`, { method: 'PATCH' })
      window.dispatchEvent(new Event('reservas-cambiaron'))
      await cargar(filtro, busqueda)
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  const conteos = {
    todos: reservas.length,
    PENDIENTE: reservas.filter((r) => coincideEstado(r, 'PENDIENTE')).length,
    CONFIRMADA: reservas.filter((r) => coincideEstado(r, 'CONFIRMADA')).length,
    cerradas: reservas.filter((r) => coincideEstado(r, 'cerradas')).length,
  }
  const visibles = reservas.filter((r) => coincideEstado(r, estado))

  let vacio = VACIOS[filtro]
  if (busqueda.trim()) vacio = `No hay reservas que coincidan con "${busqueda.trim()}".`
  else if (estado !== 'todos' && reservas.length > 0) vacio = 'No hay reservas con ese estado.'

  return (
    <div className="res">
      <header className="res-cabecera">
        <h1 className="res-titulo">Reservas</h1>
        <p className="res-ayuda">Las reservas online quedan pendientes hasta que confirmás la seña. Si no llega a tiempo, se liberan solas.</p>
      </header>

      <ReservasControls
        filtro={filtro}
        onFiltroChange={cambiarFiltro}
        busqueda={busqueda}
        onBusquedaChange={setBusqueda}
        estado={estado}
        onEstadoChange={setEstado}
        conteos={conteos}
      />

      {error && <p className="res-error" role="alert">{error}</p>}

      {cargando ? (
        <div className="res-esqueleto" aria-busy="true" aria-label="Cargando reservas">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="res-esqueleto-fila" />)}
        </div>
      ) : visibles.length === 0 ? (
        <p className="res-vacio">{vacio}</p>
      ) : (
        <ReservasTable reservas={visibles} club={club?.club_nombre || 'el club'} ahora={ahora} ocupado={ocupado} onAction={accion} />
      )}
    </div>
  )
}

export default ReservasPage
