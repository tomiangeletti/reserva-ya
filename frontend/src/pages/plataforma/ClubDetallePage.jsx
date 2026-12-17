import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'

import EliminarClub from '../../components/PlataformaPage/EliminarClub'
import EstadoClub from '../../components/PlataformaPage/EstadoClub'
import {
  ACCIONES,
  PLANES,
  fechaCorta,
  fechaHora,
  haceCuanto,
  sinUso,
  useApiPlataforma,
  vencimientoPrueba,
} from '../../components/PlataformaPage/formato'
import Button2 from '../../components/ui/button-2'
import { duracionLegible, formatoPrecio } from '../../utils/tiempo'

function ClubDetallePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const api = useApiPlataforma()
  const [club, setClub] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(null)
  const [dias, setDias] = useState(7)
  const [notas, setNotas] = useState('')

  useEffect(() => {
    api(`/clubes/${id}`)
      .then((data) => {
        setClub(data)
        setNotas(data.observaciones ?? '')
      })
      .catch((err) => setError(err.message))
  }, [api, id])

  async function ejecutar(path, opciones, mensaje) {
    setError('')
    setAviso('')
    setOcupado(true)
    try {
      const data = await api(`/clubes/${id}${path}`, { method: 'POST', ...opciones })
      setClub(data)
      setNotas(data.observaciones ?? '')
      setAviso(mensaje)
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
      setConfirmando(null)
    }
  }

  async function eliminarClub(confirmacion) {
    await api(`/clubes/${id}/eliminar`, { method: 'POST', body: { confirmacion } })
    navigate('/', { replace: true, state: { eliminado: club.nombre } })
  }

  if (!club) {
    return (
      <div className="pl">
        <Volver />
        {error ? <p className="pl-error" role="alert">{error}</p> : <p className="pl-ayuda">Cargando club…</p>}
      </div>
    )
  }

  const estado = club.estado_efectivo
  const esFree = club.plan === 'FREE'
  const puedeReactivar = estado === 'SUSPENDIDO'
  const puedeSuspender = estado === 'TRIAL' || estado === 'ACTIVO' || estado === 'VENCIDO'
  const notasCambiaron = notas.trim() !== (club.observaciones ?? '')

  return (
    <div className="pl pl-detalle">
      <Volver />

      <header className="pl-cabecera pl-cabecera-accion">
        <div className="pl-cabecera-club">
          {club.logo_url && <img className="pl-logo" src={club.logo_url} alt={`Logo de ${club.nombre}`} />}
          <div>
            <div className="pl-titulo-fila">
              <h1 className="pl-titulo">{club.nombre}</h1>
              <EstadoClub estado={estado} />
            </div>
            <a className="pl-url pl-mono" href={club.url} target="_blank" rel="noreferrer">
              {club.url.replace(/^https?:\/\//, '')}
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {error && <p className="pl-error" role="alert">{error}</p>}
      {aviso && <p className="pl-ok" role="status">{aviso}</p>}

      <div className="pl-grid">
        <div className="pl-columna">
          <section className="pl-panel">
            <PanelCabecera titulo="Suscripción" />
            <Dato label="Plan">{PLANES[club.plan] ?? club.plan}</Dato>
            {esFree && (
              <Dato label="Prueba">
                {fechaCorta(club.trial_inicia_en)} → {fechaCorta(club.trial_expira_en)}
                {vencimientoPrueba(club) && <span className="pl-sub">{vencimientoPrueba(club)}</span>}
              </Dato>
            )}
            {club.activada_en && <Dato label="Básico desde">{fechaCorta(club.activada_en)}</Dato>}
            <Dato label="Alta del club">{fechaCorta(club.creado_en)}</Dato>

            <div className="pl-acciones">
              {esFree && (
                <AccionConfirmada
                  id="basico"
                  confirmando={confirmando}
                  setConfirmando={setConfirmando}
                  ocupado={ocupado}
                  texto="Activar plan Básico"
                  pregunta="¿Activar el plan Básico? Queda activo sin vencimiento."
                  clase="btn2-primary"
                  onConfirmar={() => ejecutar('/activar-basico', {}, 'Plan Básico activado.')}
                />
              )}

              {esFree && (
                <form
                  className="pl-extender"
                  onSubmit={(e) => {
                    e.preventDefault()
                    ejecutar('/extender-prueba', { body: { dias: Number(dias) } }, `Prueba extendida ${dias} días.`)
                  }}
                >
                  <label className="pl-oculto" htmlFor="pl-dias">Días a sumar</label>
                  <input
                    id="pl-dias"
                    className="pl-input pl-input-corto pl-mono"
                    type="number"
                    min={1}
                    max={90}
                    value={dias}
                    onChange={(e) => setDias(e.target.value)}
                    required
                  />
                  <Button2 type="submit" className="btn2-sec" disabled={ocupado || estado === 'SUSPENDIDO'}>
                    Extender prueba
                  </Button2>
                </form>
              )}

              {puedeReactivar && (
                <AccionConfirmada
                  id="reactivar"
                  confirmando={confirmando}
                  setConfirmando={setConfirmando}
                  ocupado={ocupado}
                  texto="Reactivar club"
                  pregunta={esFree ? '¿Reactivar? Vuelve a la prueba si todavía no venció.' : '¿Reactivar el club?'}
                  clase="btn2-primary"
                  onConfirmar={() => ejecutar('/reactivar', {}, 'Club reactivado.')}
                />
              )}

              {puedeSuspender && (
                <AccionConfirmada
                  id="suspender"
                  confirmando={confirmando}
                  setConfirmando={setConfirmando}
                  ocupado={ocupado}
                  texto="Suspender club"
                  pregunta="¿Suspender? La página de reservas y el panel del club dejan de funcionar hasta que lo reactives."
                  clase="btn2-peligro"
                  onConfirmar={() => ejecutar('/suspender', {}, 'Club suspendido.')}
                />
              )}
            </div>
          </section>

          <section className="pl-panel">
            <PanelCabecera titulo="Notas internas" descripcion="Solo se ven en este panel. Por ejemplo, cómo paga o con quién hablar." />
            <form
              className="pl-notas"
              onSubmit={(e) => {
                e.preventDefault()
                ejecutar('/notas', { method: 'PATCH', body: { observaciones: notas } }, 'Notas guardadas.')
              }}
            >
              <textarea
                className="pl-input pl-textarea"
                value={notas}
                maxLength={500}
                rows={4}
                onChange={(e) => setNotas(e.target.value)}
                aria-label="Notas internas"
              />
              <div className="pl-notas-pie">
                <span className="pl-sub pl-mono">{notas.length}/500</span>
                <Button2 type="submit" className="btn2-sec" disabled={ocupado || !notasCambiaron}>
                  Guardar notas
                </Button2>
              </div>
            </form>
          </section>

          <section className="pl-panel">
            <PanelCabecera titulo="Historial" descripcion="Cambios hechos desde este panel." />
            {club.acciones.length === 0 ? (
              <p className="pl-panel-vacio">Sin cambios registrados.</p>
            ) : (
              <ol className="pl-historial">
                {club.acciones.map((a) => (
                  <li key={a.id}>
                    <span className="pl-historial-fecha pl-mono">{fechaHora(a.created_at)}</span>
                    <span className="pl-historial-texto">
                      {ACCIONES[a.accion] ?? a.accion}
                      {a.detalle && <span className="pl-sub"> · {a.detalle}</span>}
                    </span>
                    <span className="pl-sub">{a.usuario ?? '—'}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <EliminarClub club={club} onEliminar={eliminarClub} />
        </div>

        <div className="pl-columna">
          <section className="pl-panel">
            <PanelCabecera titulo="Uso" descripcion="Reservas creadas en los últimos 30 días." />
            <div className="pl-uso">
              <Metrica label="Reservas" valor={club.reservas_30d} />
              <Metrica label="Confirmadas" valor={club.reservas_confirmadas_30d} />
              <Metrica label="Vencidas sin seña" valor={club.reservas_vencidas_30d} />
              <Metrica label="Canchas" valor={club.canchas} />
            </div>
            <Dato label="Último acceso al panel">
              <span className={sinUso(club) ? 'pl-alerta' : ''}>{haceCuanto(club.ultimo_login_en)}</span>
            </Dato>
          </section>

          <section className="pl-panel">
            <PanelCabecera titulo="Administrador del club" />
            <Dato label="Usuario"><span className="pl-mono">{club.admin_username ?? '—'}</span></Dato>
            <Dato label="Email">{club.admin_email ?? '—'}</Dato>
          </section>

          {club.config && (
            <section className="pl-panel">
              <PanelCabecera titulo="Configuración del club" descripcion="La carga el club desde su panel." />
              <Dato label="Dirección">{club.config.direccion || '—'}</Dato>
              <Dato label="Alias"><span className="pl-mono">{club.config.alias_transferencia || '—'}</span></Dato>
              <Dato label="WhatsApp"><span className="pl-mono">{club.config.telefono_whatsapp || '—'}</span></Dato>
            </section>
          )}

          <section className="pl-panel">
            <PanelCabecera titulo="Canchas" descripcion="Precio, seña y horario de cada una." />
            {club.canchas_detalle.map((c) => (
              <Dato key={c.id} label={c.nombre}>
                <span className={c.activo ? '' : 'pl-sub'}>
                  {c.deporte}{!c.activo && ' · desactivada'}
                </span>
                <span className="pl-sub pl-mono">
                  {formatoPrecio(c.precio)} · seña {formatoPrecio(c.monto_senia)} · {c.hora_apertura.slice(0, 5)}–{c.hora_cierre.slice(0, 5)} · {duracionLegible(c.duracion_turno)}
                </span>
              </Dato>
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}

function Volver() {
  return (
    <Link className="pl-volver" to="/">
      <ArrowLeft size={14} aria-hidden="true" />
      Clubes
    </Link>
  )
}

function PanelCabecera({ titulo, descripcion }) {
  return (
    <div className="pl-panel-cabecera">
      <h2 className="pl-panel-titulo">{titulo}</h2>
      {descripcion && <p className="pl-panel-descripcion">{descripcion}</p>}
    </div>
  )
}

function Dato({ label, children }) {
  return (
    <div className="pl-dato">
      <span className="pl-dato-label">{label}</span>
      <span className="pl-dato-valor">{children}</span>
    </div>
  )
}

function Metrica({ label, valor }) {
  return (
    <div className="pl-metrica">
      <span className="pl-metrica-valor pl-mono">{valor}</span>
      <span className="pl-metrica-label">{label}</span>
    </div>
  )
}

/** Botón que pide confirmación en el lugar antes de ejecutar la acción. */
function AccionConfirmada({ id, confirmando, setConfirmando, ocupado, texto, pregunta, clase, onConfirmar }) {
  if (confirmando !== id) {
    return (
      <Button2 className={clase} disabled={ocupado} onClick={() => setConfirmando(id)}>
        {texto}
      </Button2>
    )
  }
  return (
    <div className="pl-confirmar" role="group" aria-label={texto}>
      <p>{pregunta}</p>
      <div className="pl-confirmar-botones">
        <Button2 className={clase} disabled={ocupado} onClick={onConfirmar}>
          {ocupado ? 'Aplicando…' : 'Confirmar'}
        </Button2>
        <Button2 className="btn2-sec" disabled={ocupado} onClick={() => setConfirmando(null)}>
          Cancelar
        </Button2>
      </div>
    </div>
  )
}

export default ClubDetallePage
