import { useEffect, useState } from 'react'

import { apiFetch } from '../../api/client'
import { useActualizarClub, useClub } from '../../api/club'
import LogoSection from '../../components/ConfiguracionPage/LogoSection'
import FotosSection from '../../components/ConfiguracionPage/FotosSection'
import ClubSettingsForm from '../../components/ConfiguracionPage/ClubSettingsForm'
import CourtsSection from '../../components/ConfiguracionPage/CourtsSection'
import FixedTurnsSection from '../../components/ConfiguracionPage/FixedTurnsSection'
import OpeningDaysSection from '../../components/ConfiguracionPage/OpeningDaysSection'
import Button2 from '../../components/ui/button-2'
import { sumarMinutos } from '../../components/CanchasPage/utils'
import { cierraAMedianoche, horasDeGrilla } from '../../utils/grilla'
import './ConfiguracionPage.css'

const TURNO_INICIAL = { cancha_id: '', dia_semana: 1, hora_desde: '', hora_hasta: '', nombre: '' }

function aFormulario(config) {
  return { ...config }
}

const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6]

const CAMPOS = ['direccion', 'alias_transferencia', 'telefono_whatsapp']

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
  const club = useClub()
  const actualizarClub = useActualizarClub()
  const [form, setForm] = useState(null)
  const [guardado, setGuardado] = useState(null)
  const [canchas, setCanchas] = useState([])
  const [turnos, setTurnos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [showTurno, setShowTurno] = useState(false)
  const [turnoForm, setTurnoForm] = useState(TURNO_INICIAL)
  const [dias, setDias] = useState(TODOS_LOS_DIAS)
  const [diasGuardados, setDiasGuardados] = useState(TODOS_LOS_DIAS)
  const [guardandoDias, setGuardandoDias] = useState(false)
  const [errorDias, setErrorDias] = useState('')
  const [diasOk, setDiasOk] = useState(false)
  const [fotos, setFotos] = useState(null)
  const [errorFotos, setErrorFotos] = useState('')

  useEffect(() => {
    Promise.all([apiFetch('/config'), apiFetch('/canchas/todas'), apiFetch('/turnos-fijos')])
      .then(([config, canchasData, turnosData]) => {
        setForm(aFormulario(config))
        setGuardado(aFormulario(config))
        setDias(config.dias_abiertos ?? TODOS_LOS_DIAS)
        setDiasGuardados(config.dias_abiertos ?? TODOS_LOS_DIAS)
        setCanchas(canchasData)
        setTurnos(turnosData)
        const primera = canchasData.find((c) => c.activo)
        if (primera) setTurnoForm((current) => ({ ...current, cancha_id: primera.id }))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
    // Las fotos van aparte: si fallan, el resto de la configuración se puede usar igual.
    apiFetch('/config/fotos')
      .then(setFotos)
      .catch((err) => setErrorFotos(err.message))
  }, [])

  // Los horarios del formulario de turno fijo son los de la cancha elegida.
  const canchaTurno = canchas.find((c) => c.id === turnoForm.cancha_id)
  const duracion = canchaTurno?.duracion_turno ?? 90
  const horas = canchaTurno ? horasDeGrilla(canchaTurno.hora_apertura, canchaTurno.hora_cierre, duracion) : []
  const finales = horas.map((hora) => sumarMinutos(hora, duracion))
  const cierreEsMedianoche = cierraAMedianoche(canchaTurno?.hora_cierre)

  async function subirLogo(archivo) {
    const datos = new FormData()
    datos.append('archivo', archivo)
    actualizarClub(await apiFetch('/config/logo', { method: 'POST', body: datos }))
  }

  async function quitarLogo() {
    actualizarClub(await apiFetch('/config/logo', { method: 'DELETE' }))
  }

  async function subirFoto(archivo) {
    const datos = new FormData()
    datos.append('archivo', archivo)
    setFotos(await apiFetch('/config/fotos', { method: 'POST', body: datos }))
  }

  async function borrarFoto(id) {
    setFotos(await apiFetch(`/config/fotos/${id}`, { method: 'DELETE' }))
  }

  // Intercambia la foto con su vecina (delta -1: izquierda, 1: derecha).
  async function moverFoto(index, delta) {
    const ids = fotos.map((foto) => foto.id)
    const destino = index + delta
    if (destino < 0 || destino >= ids.length) return
    ;[ids[index], ids[destino]] = [ids[destino], ids[index]]
    setFotos(await apiFetch('/config/fotos/orden', { method: 'PUT', body: { ids } }))
  }

  async function guardarCancha(id, body) {
    await apiFetch(id ? `/canchas/${id}` : '/canchas', { method: id ? 'PATCH' : 'POST', body })
    const actualizadas = await apiFetch('/canchas/todas')
    setCanchas(actualizadas)
    if (!actualizadas.some((c) => c.id === turnoForm.cancha_id && c.activo)) {
      setTurnoForm((current) => ({ ...current, cancha_id: actualizadas.find((c) => c.activo)?.id ?? '', hora_desde: '', hora_hasta: '' }))
    }
  }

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
    const payload = Object.fromEntries(CAMPOS.map((campo) => [campo, form[campo]]))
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

  function alternarDia(dia) {
    setDias((actuales) => (actuales.includes(dia) ? actuales.filter((d) => d !== dia) : [...actuales, dia].sort((a, b) => a - b)))
    setDiasOk(false)
    setErrorDias('')
  }

  async function guardarDias() {
    setGuardandoDias(true)
    setErrorDias('')
    setDiasOk(false)
    try {
      const updated = await apiFetch('/config/dias-apertura', { method: 'PUT', body: { dias_abiertos: dias } })
      setDias(updated.dias_abiertos)
      setDiasGuardados(updated.dias_abiertos)
      actualizarClub(updated)
      setDiasOk(true)
    } catch (err) {
      setErrorDias(err.message)
    } finally {
      setGuardandoDias(false)
    }
  }

  function descartarDias() {
    setDias(diasGuardados)
    setErrorDias('')
  }

  function handleTurnoChange(changes) {
    setTurnoForm((current) => {
      // Al cambiar de cancha cambia la grilla: se vuelve a elegir el horario.
      if ('cancha_id' in changes) return { ...current, ...changes, hora_desde: '', hora_hasta: '' }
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
      setTurnoForm({ ...TURNO_INICIAL, cancha_id: turnoForm.cancha_id })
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
        <p className="cfg-ayuda">Canchas con sus precios y horarios, días de apertura, datos que ve el jugador al reservar y los turnos fijos del club.</p>
      </header>

      <LogoSection club={club} onSubir={subirLogo} onQuitar={quitarLogo} />

      <FotosSection
        fotos={fotos}
        errorCarga={errorFotos}
        nombreClub={club?.club_nombre}
        onSubir={subirFoto}
        onBorrar={borrarFoto}
        onMover={moverFoto}
      />

      <CourtsSection canchas={canchas} onGuardar={guardarCancha} />

      <OpeningDaysSection
        abiertos={dias}
        guardados={diasGuardados}
        guardando={guardandoDias}
        error={errorDias}
        guardado={diasOk}
        onToggle={alternarDia}
        onGuardar={guardarDias}
        onDescartar={descartarDias}
      />

      <form className="cfg-form" onSubmit={handleSubmit}>
        <ClubSettingsForm form={form} onChange={handleChange} />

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
