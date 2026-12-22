import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiFetch } from '../../api/client'
import BookingForm from '../../components/ReservarPage/BookingForm'
import BookingHeader from '../../components/ReservarPage/BookingHeader'
import BookingProgress from '../../components/ReservarPage/BookingProgress'
import BookingSuccess from '../../components/ReservarPage/BookingSuccess'
import BookingSummary from '../../components/ReservarPage/BookingSummary'
import CourtPicker from '../../components/ReservarPage/CourtPicker'
import SportPicker from '../../components/ReservarPage/SportPicker'
import DatePicker from '../../components/ReservarPage/DatePicker'
import DepositInfo from '../../components/ReservarPage/DepositInfo'
import FotosCarrusel from '../../components/ReservarPage/FotosCarrusel'
import TimeSlots from '../../components/ReservarPage/TimeSlots'
import Button2 from '../../components/ui/button-2'
import { clubAbreEl, tienePrecioDinamico } from '../../utils/grilla'
import './ReservarPage.css'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const DIAS_PREVISTOS = 14

function fechaLocalISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatoDiaLargo(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return `${DIAS[new Date(year, month - 1, day).getDay()]} ${day} de ${MESES[month - 1]}`
}

function formatoPrecio(value) {
  return `$${Number(value).toLocaleString('es-AR')}`
}

function proximosDias(cantidad) {
  const hoy = new Date()
  return Array.from({ length: cantidad }, (_, index) => {
    const date = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + index)
    return { fecha: fechaLocalISO(date), nombre: index === 0 ? 'Hoy' : DIAS_CORTOS[date.getDay()], numero: date.getDate() }
  })
}

/** Primer día que abre el club (o hoy, si ninguno de la lista abre). */
function primerDiaAbierto(dias, diasAbiertos) {
  return (dias.find((dia) => clubAbreEl(dia.fecha, diasAbiertos)) ?? dias[0]).fecha
}

function ReservarPage() {
  const proximos = useMemo(() => proximosDias(DIAS_PREVISTOS), [])
  const [config, setConfig] = useState(null)
  const [canchas, setCanchas] = useState([])
  const [fecha, setFecha] = useState('')
  const [deporte, setDeporte] = useState(null)
  const [cancha, setCancha] = useState(null)
  const [disponibilidad, setDisponibilidad] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [paso, setPaso] = useState(1)
  const [turno, setTurno] = useState(null)
  const [form, setForm] = useState({ nombre: '', telefono: '' })
  const [enviando, setEnviando] = useState(false)
  const [reserva, setReserva] = useState(null)

  useEffect(() => {
    Promise.all([apiFetch('/config'), apiFetch('/canchas')])
      .then(([cfg, cs]) => {
        setConfig(cfg)
        setCanchas(cs)
        setFecha((current) => current || primerDiaAbierto(proximos, cfg.dias_abiertos))
        setDeporte((current) => current ?? cs[0]?.deporte ?? null)
        setCancha((current) => current ?? cs[0]?.id ?? null)
      })
      .catch((e) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Los días que el club no abre se muestran deshabilitados.
  const dias = useMemo(
    () => proximos.map((dia) => ({ ...dia, cerrado: !clubAbreEl(dia.fecha, config?.dias_abiertos) })),
    [proximos, config],
  )
  const fechaCerrada = dias.some((dia) => dia.fecha === fecha && dia.cerrado)

  useEffect(() => {
    if (!fecha || !cancha || fechaCerrada) return
    let activo = true
    apiFetch(`/disponibilidad?cancha_id=${cancha}&fecha=${fecha}`)
      .then((slots) => { if (activo) setDisponibilidad(slots) })
      .catch((e) => { if (activo) setError(e.message) })
      .finally(() => { if (activo) setLoading(false) })
    return () => { activo = false }
  }, [fecha, cancha, refreshKey, fechaCerrada])

  const canchaElegida = canchas.find((item) => item.id === cancha) ?? null
  const canchaPrecio = canchaElegida?.precio

  const horarios = useMemo(() => {
    if (!disponibilidad || fechaCerrada) return []
    const ahora = new Date()
    const ahoraMin = ahora.getHours() * 60 + ahora.getMinutes()
    return disponibilidad
      // El precio de cada turno lo manda el backend (precio dinámico); si no viene, el de la cancha.
      .map((slot) => ({ hora: slot.hora_inicio.slice(0, 5), disponible: slot.disponible, precio: slot.precio ?? canchaPrecio }))
      .filter((slot) => {
        if (fecha !== dias[0].fecha) return true
        const [hours, minutes] = slot.hora.split(':').map(Number)
        return hours * 60 + minutes > ahoraMin
      })
  }, [disponibilidad, fecha, dias, fechaCerrada, canchaPrecio])

  // Si se toca lo que ya está elegido no se vuelve a pedir la disponibilidad
  // (el efecto no corre), así que no hay que marcar "cargando".
  function seleccionarFecha(nuevaFecha) {
    if (nuevaFecha === fecha) return
    setFecha(nuevaFecha)
    setTurno(null)
    setError('')
    setLoading(true)
  }

  // Deportes en el orden en que vienen las canchas; el paso solo aparece si hay más de uno.
  const deportes = useMemo(() => [...new Set(canchas.map((c) => c.deporte))], [canchas])
  const canchasDelDeporte = useMemo(() => canchas.filter((c) => c.deporte === deporte), [canchas, deporte])

  // Precio, seña y duración son de la cancha elegida; el resto, del club.
  // Con precio dinámico, el precio es el del horario elegido.
  const configCancha = useMemo(() => {
    if (!config || !canchaElegida) return config
    return {
      ...config,
      precio_cancha_default: turno?.precio ?? canchaElegida.precio,
      monto_senia_default: canchaElegida.monto_senia,
      duracion_turno: canchaElegida.duracion_turno,
    }
  }, [config, canchaElegida, turno])

  function seleccionarDeporte(nuevoDeporte) {
    if (nuevoDeporte === deporte) return
    setDeporte(nuevoDeporte)
    seleccionarCancha(canchas.find((c) => c.deporte === nuevoDeporte)?.id ?? null)
  }

  function seleccionarCancha(nuevaCancha) {
    if (nuevaCancha === cancha) return
    setCancha(nuevaCancha)
    setTurno(null)
    setError('')
    setLoading(true)
  }

  function elegirTurno(hora) {
    const precio = horarios.find((item) => item.hora === hora)?.precio ?? canchaElegida?.precio
    setTurno({ cancha_id: cancha, cancha_nombre: canchaElegida?.nombre, fecha, hora, precio })
    setError('')
  }

  function continuar() {
    if (!turno) return
    setPaso(2)
    window.scrollTo({ top: 0 })
  }

  async function confirmar(e) {
    e.preventDefault()
    if (!turno) return
    setError('')
    setEnviando(true)
    try {
      const nuevaReserva = await apiFetch('/reservas', {
        method: 'POST',
        body: { cancha_id: turno.cancha_id, fecha: turno.fecha, hora_inicio: `${turno.hora}:00`, nombre_cliente: form.nombre.trim(), telefono_cliente: form.telefono.trim() },
      })
      setReserva(nuevaReserva)
      setPaso(3)
    } catch (err) {
      setError(err.message)
      if (err.status === 409) {
        setTurno(null)
        setPaso(1)
        setLoading(true)
        setRefreshKey((key) => key + 1)
      }
    } finally { setEnviando(false) }
  }

  function volverInicio() {
    setPaso(1)
    setTurno(null)
    setReserva(null)
    setForm({ nombre: '', telefono: '' })
    setError('')
    setRefreshKey((key) => key + 1)
  }

  function linkWhatsApp() {
    const numero = (config?.telefono_whatsapp ?? '').replace(/\D/g, '')
    const texto = `Hola! ${form.nombre.trim()} acaba de reservar la ${turno.cancha_nombre} el ${formatoDiaLargo(turno.fecha)} a las ${turno.hora} hs. Adjunto el comprobante de la seña de ${formatoPrecio(configCancha?.monto_senia_default)}.`
    const base = numero ? `https://wa.me/${numero}` : 'https://wa.me/'
    return `${base}?text=${encodeURIComponent(texto)}`
  }

  if (!config || canchas.length === 0) {
    return <main className="reservar-page"><div className="reservar-card">{error ? <p className="reservar-error">{error}</p> : <p className="reservar-hint">Cargando…</p>}</div></main>
  }

  return (
    <main className="reservar-page">
      <div className="reservar-wrap">
        <BookingHeader paso={paso} />
        {/* Solo en el paso 1: en los demás no hace falta y distrae del formulario. */}
        {paso === 1 && <FotosCarrusel fotos={config.fotos} nombreClub={config.club_nombre || 'el club'} />}
        <BookingProgress paso={paso} />

        {paso === 1 && (
          <section className="reservar-step">
            <h2 className="reservar-step-title">Elegí tu turno</h2>
            <div className="reservar-grupo">
              <p className="reservar-grupo-label"><span>Día</span><span>{MESES[Number(fecha.slice(5, 7)) - 1]}</span></p>
              <DatePicker dias={dias} fecha={fecha} onSelect={seleccionarFecha} />
            </div>
            {deportes.length > 1 && (
              <div className="reservar-grupo">
                <p className="reservar-grupo-label"><span>Deporte</span></p>
                <SportPicker deportes={deportes} deporte={deporte} onSelect={seleccionarDeporte} />
              </div>
            )}
            <div className="reservar-grupo">
              <p className="reservar-grupo-label">
                <span>Cancha</span>
                {canchaElegida && (
                  <span className="reservar-mono">
                    {formatoPrecio(canchaElegida.precio)}
                    {tienePrecioDinamico(canchaElegida) && ` · ${formatoPrecio(canchaElegida.precio_diferencial)} desde ${canchaElegida.precio_desde_hora.slice(0, 5)}`}
                  </span>
                )}
              </p>
              <CourtPicker canchas={canchasDelDeporte} cancha={cancha} onSelect={seleccionarCancha} />
            </div>
            {error && <p className="reservar-error">{error}</p>}
            <div className="reservar-grupo">
              <p className="reservar-grupo-label">
                <span>Horario</span>
                {canchaElegida && <span className="reservar-mono">{canchaElegida.duracion_turno} min</span>}
              </p>
              <TimeSlots loading={loading && !fechaCerrada} cerrado={fechaCerrada} horarios={horarios} seleccionada={turno?.hora} onSelect={elegirTurno} />
            </div>
            <div className="reservar-barra">
              <div className="reservar-barra-info" aria-live="polite">
                <p className="reservar-barra-turno">
                  {turno ? `${formatoDiaLargo(turno.fecha)}, ${turno.cancha_nombre}, ${turno.hora} hs` : 'Elegí un horario'}
                </p>
                <p className="reservar-barra-senia">
                  {Number(configCancha.monto_senia_default) > 0
                    ? <>Seña <span className="reservar-mono">{formatoPrecio(configCancha.monto_senia_default)}</span></>
                    : 'Sin seña'}
                </p>
              </div>
              <Button2 className="btn2-primary" disabled={!turno} onClick={continuar}>Continuar</Button2>
            </div>
          </section>
        )}

        {paso === 2 && turno && (
          <section className="reservar-step">
            <h2 className="reservar-step-title">Confirmá tus datos</h2>
            <BookingSummary turno={turno} config={configCancha} formatoDia={formatoDiaLargo} formatoPrecio={formatoPrecio} />
            <DepositInfo config={configCancha} formatoPrecio={formatoPrecio} />
            <BookingForm form={form} enviando={enviando} error={error} onChange={setForm} onSubmit={confirmar} onBack={() => setPaso(1)} />
          </section>
        )}

        {paso === 3 && reserva && (
          <BookingSuccess turno={turno} config={configCancha} confirmada={reserva.estado === 'CONFIRMADA'} formatoDia={formatoDiaLargo} formatoPrecio={formatoPrecio} whatsappUrl={linkWhatsApp()} onRestart={volverInicio} />
        )}
      </div>
      <footer className="reservar-footer">
        <span>Desarrollado por <a href="https://github.com/tomiangeletti" target="_blank" rel="noreferrer">Tomas Angeletti</a></span>
        <Link to="/privacidad">Privacidad</Link>
      </footer>
    </main>
  )
}

export default ReservarPage
