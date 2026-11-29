import { useEffect, useState } from 'react'

import { apiFetch } from '../../api/client'
import ClubSettingsForm from '../../components/ConfiguracionPage/ClubSettingsForm'
import FixedTurnsSection from '../../components/ConfiguracionPage/FixedTurnsSection'
import Button2 from '../../components/ui/button-2'
import { sumarMinutos } from '../../components/CanchasPage/utils'
import './ConfiguracionPage.css'

function toTimeInput(value) {
  return value?.slice(0, 5) ?? ''
}

function horasDeGrilla(apertura, cierre, duracion) {
  const a = new Date(2000, 0, 1, Number(apertura?.slice(0, 2) ?? 0), Number(apertura?.slice(3, 5) ?? 0))
  let c = new Date(2000, 0, 1, Number(cierre?.slice(0, 2) ?? 0), Number(cierre?.slice(3, 5) ?? 0))
  if (cierre === '23:59') {
    c = new Date(2000, 0, 2, 0, 0)
  } else if (c <= a) {
    c = new Date(2000, 0, 2, c.getHours(), c.getMinutes())
  }
  const horas = []
  const actual = new Date(a)
  while (actual.getTime() + duracion * 60000 <= c.getTime()) {
    horas.push(`${String(actual.getHours()).padStart(2, '0')}:${String(actual.getMinutes()).padStart(2, '0')}`)
    actual.setTime(actual.getTime() + duracion * 60000)
  }
  return horas
}

const TURNO_INICIAL = { cancha_id: '', dia_semana: 1, hora_desde: '', hora_hasta: '', nombre: '' }

function aFormulario(config) {
  return { ...config, hora_apertura: toTimeInput(config.hora_apertura), hora_cierre: toTimeInput(config.hora_cierre) }
}

const CAMPOS = ['precio_cancha_default', 'monto_senia_default', 'adicional_pelotas', 'hora_apertura', 'hora_cierre', 'duracion_turno', 'direccion', 'alias_transferencia', 'telefono_whatsapp']

function mismoValor(a, b) {
  const textoA = String(a ?? '')
  const textoB = String(b ?? '')
  // "10000" y "10000.00" son el mismo monto.
  if (textoA !== '' && textoB !== '' && !Number.isNaN(Number(textoA)) && !Number.isNaN(Number(textoB))) {
    return Number(textoA) === Number(textoB)
  }
  return textoA === textoB
}

function hayCambios(form, guardado) {
  if (!form || !guardado) return false
  return CAMPOS.some((campo) => !mismoValor(form[campo], guardado[campo]))
}

function ConfiguracionPage() {
  const [form, setForm] = useState(null)
  const [guardado, setGuardado] = useState(null)
  const [canchas, setCanchas] = useState([])
  const [turnos, setTurnos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [showTurno, setShowTurno] = useState(false)
  const [turnoForm, setTurnoForm] = useState(TURNO_INICIAL)

  useEffect(() => {
    Promise.all([apiFetch('/config'), apiFetch('/canchas'), apiFetch('/turnos-fijos')])
      .then(([config, canchasData, turnosData]) => {
        setForm(aFormulario(config))
        setGuardado(aFormulario(config))
        setCanchas(canchasData)
        setTurnos(turnosData)
        if (canchasData.length > 0) setTurnoForm((current) => ({ ...current, cancha_id: canchasData[0].id }))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const duracion = Number(form?.duracion_turno ?? 90)
  const horas = horasDeGrilla(form?.hora_apertura, form?.hora_cierre, duracion)
  const finales = horas.map((hora) => sumarMinutos(hora, duracion))
  const cierreEsMedianoche = form?.hora_cierre === '00:00' || form?.hora_cierre === '23:59'

  function handleChange(e) {
    const { name, value } = e.target
    setForm((current) => ({ ...current, [name]: value }))
    setSaved(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSaved(false)
    setLoading(true)
    const payload = { ...form }
    for (const key of ['hora_apertura', 'hora_cierre']) {
      if (payload[key]) payload[key] = `${payload[key]}:00`
      else delete payload[key]
    }
    payload.duracion_turno = Number(payload.duracion_turno)
    try {
      const updated = await apiFetch('/config', { method: 'PATCH', body: payload })
      setForm(aFormulario(updated))
      setGuardado(aFormulario(updated))
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function handleTurnoChange(changes) {
    setTurnoForm((current) => {
      if (!('hora_desde' in changes)) return { ...current, ...changes }
      const index = horas.indexOf(changes.hora_desde)
      const siguiente = finales[index] ?? ''
      return { ...current, ...changes, hora_hasta: siguiente }
    })
  }

  async function guardarTurno(e) {
    e.preventDefault()
    setError('')
    try {
      await apiFetch('/turnos-fijos', {
        method: 'POST',
        body: {
          cancha_id: turnoForm.cancha_id,
          dia_semana: Number(turnoForm.dia_semana),
          hora_inicio: `${turnoForm.hora_desde}:00`,
          hora_fin: turnoForm.hora_hasta ? `${turnoForm.hora_hasta}:00` : null,
          nombre: turnoForm.nombre,
        },
      })
      setTurnoForm({ ...TURNO_INICIAL, cancha_id: canchas[0]?.id ?? '' })
      setShowTurno(false)
      setTurnos(await apiFetch('/turnos-fijos'))
    } catch (err) { setError(err.message) }
  }

  async function alternarTurno(id) {
    setError('')
    try {
      await apiFetch(`/turnos-fijos/${id}`, { method: 'PATCH' })
      setTurnos(await apiFetch('/turnos-fijos'))
    } catch (err) { setError(err.message) }
  }

  async function eliminarTurno(id) {
    setError('')
    try {
      await apiFetch(`/turnos-fijos/${id}`, { method: 'DELETE' })
      setTurnos(await apiFetch('/turnos-fijos'))
    } catch (err) { setError(err.message) }
  }

  function descartar() {
    setForm(guardado)
    setError('')
  }

  const cambios = hayCambios(form, guardado)

  if (loading && !form) {
    return (
      <div className="cfg" aria-busy="true" aria-label="Cargando configuración">
        <div className="cfg-esqueleto" />
        <div className="cfg-esqueleto" />
      </div>
    )
  }
  if (!form) return <div className="cfg"><p className="cfg-error" role="alert">{error || 'No se pudo cargar la configuración.'}</p></div>

  return (
    <div className="cfg">
      <header className="cfg-cabecera">
        <h1 className="cfg-titulo">Configuración</h1>
        <p className="cfg-ayuda">Precios, horarios y datos que ve el jugador al reservar, y los turnos fijos del club.</p>
      </header>

      <form className="cfg-form" onSubmit={handleSubmit}>
        <ClubSettingsForm form={form} horas={horas} onChange={handleChange} />

        {(cambios || saved || (error && !showTurno)) && (
          <div className={`cfg-barra ${cambios ? 'pendiente' : ''}`} role="status">
            <span className="cfg-barra-texto">
              {error && !showTurno ? <span className="cfg-barra-error">{error}</span>
                : cambios ? 'Tenés cambios sin guardar'
                  : 'Cambios guardados'}
            </span>
            {cambios && (
              <div className="cfg-barra-acciones">
                <Button2 className="btn2-sec cfg-btn" onClick={descartar} disabled={loading}>Descartar</Button2>
                <Button2 type="submit" className="btn2-primary cfg-btn" disabled={loading}>{loading ? 'Guardando…' : 'Guardar cambios'}</Button2>
              </div>
            )}
          </div>
        )}
      </form>

      {error && showTurno && <p className="cfg-error" role="alert">{error}</p>}
      <FixedTurnsSection
        canchas={canchas}
        turnos={turnos}
        showForm={showTurno}
        form={turnoForm}
        horas={horas}
        finales={finales}
        cierreEsMedianoche={cierreEsMedianoche}
        onToggleForm={() => setShowTurno((visible) => !visible)}
        onChange={handleTurnoChange}
        onSubmit={guardarTurno}
        onToggleTurno={alternarTurno}
        onDeleteTurno={eliminarTurno}
      />
    </div>
  )
}

export default ConfiguracionPage
