import { useCallback, useEffect, useState } from 'react'

import { apiFetch } from '../../api/client'
import CanchasControls from '../../components/CanchasPage/CanchasControls'
import CanchasModal from '../../components/CanchasPage/CanchasModal'
import Grilla, { GrillaLeyenda } from '../../components/CanchasPage/Grilla'
import { diaDeFecha, sumarMinutos } from '../../components/CanchasPage/utils'
import { duracionLegible } from '../../utils/tiempo'
import './CanchasPage.css'

/**
 * Agrupa las canchas que comparten grilla (mismo deporte, duración y horarios)
 * para mostrar una tabla por grupo: cada grupo tiene sus propias columnas de hora.
 */
function agruparPorGrilla(grilla) {
  const grupos = []
  for (const cancha of grilla) {
    const horas = cancha.slots.map((s) => s.hora_inicio).join(',')
    const clave = `${cancha.deporte}|${cancha.duracion_turno}|${horas}`
    const grupo = grupos.find((g) => g.clave === clave)
    if (grupo) grupo.canchas.push(cancha)
    else grupos.push({ clave, deporte: cancha.deporte, duracion: cancha.duracion_turno, canchas: [cancha] })
  }
  return grupos
}

function hoyLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function CanchasPage() {
  const [fecha, setFecha] = useState(hoyLocal())
  const [grilla, setGrilla] = useState([])
  const [turnos, setTurnos] = useState([])
  const [bloqueos, setBloqueos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)

  const cargarDatos = useCallback(async (f) => {
    const [g, t, b] = await Promise.all([
      apiFetch(`/canchas/grilla?fecha=${f}`),
      apiFetch('/turnos-fijos'),
      apiFetch(`/bloqueos-puntuales?fecha=${f}`),
    ])
    return { g, t, b }
  }, [])

  const aplicar = useCallback(({ g, t, b }) => {
    setError('')
    setGrilla(g)
    setTurnos(t)
    setBloqueos(b)
  }, [])

  useEffect(() => {
    let activo = true
    cargarDatos(fecha)
      .then((datos) => {
        if (activo) aplicar(datos)
      })
      .catch((e) => {
        if (activo) setError(e.message)
      })
      .finally(() => {
        if (activo) setLoading(false)
      })
    return () => { activo = false }
  }, [cargarDatos, aplicar, fecha])

  function abrirCelda(cancha, slot) {
    setError('')
    const hora = slot.hora_inicio.slice(0, 5)
    const canchaId = cancha.cancha_id
    const duracion = cancha.duracion_turno

    if (slot.estado === 'libre') {
      setModal({ tipo: 'nuevo', canchaId, canchaNombre: cancha.cancha_nombre, duracion, hora, modo: 'bloqueo', nombre: '' })
    } else if (slot.estado === 'turno_fijo') {
      const turno = turnos.find((t) => t.cancha_id === canchaId && t.hora_inicio.slice(0, 5) === hora)
      setModal({ tipo: 'turno_fijo', turno, canchaNombre: cancha.cancha_nombre })
    } else if (slot.estado === 'bloqueo') {
      const bloqueo = bloqueos.find((b) => b.cancha_id === canchaId && b.hora_inicio.slice(0, 5) === hora)
      setModal({ tipo: 'bloqueo', bloqueo, canchaNombre: cancha.cancha_nombre })
    } else {
      setModal({ tipo: 'reserva', slot, canchaNombre: cancha.cancha_nombre })
    }
  }

  async function guardarNuevo() {
    if (!modal || modal.tipo !== 'nuevo') return
    setError('')
    try {
      if (modal.modo === 'bloqueo') {
        await apiFetch('/bloqueos-puntuales', {
          method: 'POST',
          body: { cancha_id: modal.canchaId, fecha, hora_inicio: `${modal.hora}:00`, motivo: modal.nombre },
        })
      } else {
        await apiFetch('/turnos-fijos', {
          method: 'POST',
          body: {
            cancha_id: modal.canchaId,
            dia_semana: diaDeFecha(fecha),
            hora_inicio: `${modal.hora}:00`,
            hora_fin: `${sumarMinutos(modal.hora, modal.duracion)}:00`,
            nombre: modal.nombre,
          },
        })
      }
      setModal(null)
      aplicar(await cargarDatos(fecha))
    } catch (e) {
      setError(e.message)
    }
  }

  async function alternarTurno(id) {
    try {
      await apiFetch(`/turnos-fijos/${id}`, { method: 'PATCH' })
      aplicar(await cargarDatos(fecha))
      setModal(null)
    } catch (e) { setError(e.message) }
  }

  async function eliminarTurno(id) {
    try {
      await apiFetch(`/turnos-fijos/${id}`, { method: 'DELETE' })
      aplicar(await cargarDatos(fecha))
      setModal(null)
    } catch (e) { setError(e.message) }
  }

  async function eliminarBloqueo(id) {
    try {
      await apiFetch(`/bloqueos-puntuales/${id}`, { method: 'DELETE' })
      aplicar(await cargarDatos(fecha))
      setModal(null)
    } catch (e) { setError(e.message) }
  }

  const grupos = agruparPorGrilla(grilla)

  return (
    <div className="canchas-page">
      <header className="canchas-header">
        <h1 className="canchas-titulo">Canchas y turnos</h1>
        <p className="canchas-ayuda">Tocá un horario libre para ocuparlo con una reserva por WhatsApp o un turno fijo. Tocá uno ocupado para ver el detalle o liberarlo.</p>
      </header>
      <CanchasControls fecha={fecha} onFechaChange={setFecha} />
      {error && !modal && <p className="canchas-error">{error}</p>}
      {loading && grilla.length === 0 && <p className="canchas-ayuda">Cargando…</p>}
      {!loading && grilla.length > 0 && (
        <>
          <GrillaLeyenda />
          {grupos.map((grupo) => (
            <section key={grupo.clave} className="canchas-grupo">
              {grupos.length > 1 && (
                <h2 className="canchas-grupo-titulo">
                  {grupo.deporte}
                  <span className="canchas-grupo-detalle">turnos de {duracionLegible(grupo.duracion)}</span>
                </h2>
              )}
              <Grilla data={grupo.canchas} onCellClick={abrirCelda} />
            </section>
          ))}
        </>
      )}
      <CanchasModal
        modal={modal}
        fecha={fecha}
        error={error}
        duracion={modal?.duracion ?? 90}
        onChange={setModal}
        onClose={() => setModal(null)}
        onSave={guardarNuevo}
        onToggleTurno={alternarTurno}
        onDeleteTurno={eliminarTurno}
        onDeleteBloqueo={eliminarBloqueo}
      />
    </div>
  )
}

export default CanchasPage
