import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'

import { horaCorta, horasDeGrilla, tienePrecioDinamico } from '../../utils/grilla'
import { duracionLegible, formatoPrecio } from '../../utils/tiempo'
import Button2 from '../ui/button-2'
import Switch from '../ui/switch'

const DEPORTES_SUGERIDOS = ['Pádel', 'Fútbol 5', 'Fútbol 7', 'Fútbol 11', 'Tenis', 'Básquet', 'Vóley', 'Squash']
const CAMPOS = ['nombre', 'deporte', 'precio', 'monto_senia', 'duracion_turno', 'hora_apertura', 'hora_cierre']

/** Datos de una cancha para el formulario (horas en HH:MM). */
function aFormulario(cancha) {
  return {
    nombre: cancha.nombre,
    deporte: cancha.deporte,
    precio: String(Number(cancha.precio)),
    monto_senia: String(Number(cancha.monto_senia)),
    duracion_turno: String(cancha.duracion_turno),
    hora_apertura: horaCorta(cancha.hora_apertura),
    hora_cierre: horaCorta(cancha.hora_cierre),
    precio_dinamico: tienePrecioDinamico(cancha),
    precio_desde_hora: horaCorta(cancha.precio_desde_hora),
    precio_diferencial: cancha.precio_diferencial != null ? String(Number(cancha.precio_diferencial)) : '',
  }
}

/** Hubo cambios en el precio dinámico (sus campos solo cuentan si está habilitado). */
function cambioPrecioDinamico(form, inicial) {
  if (form.precio_dinamico !== inicial.precio_dinamico) return true
  return form.precio_dinamico && (
    form.precio_desde_hora !== inicial.precio_desde_hora || form.precio_diferencial !== inicial.precio_diferencial
  )
}

/** Valores para una cancha nueva: los de la última cancha, con otro nombre. */
function formularioNuevo(canchas) {
  const base = canchas.find((c) => c.activo) ?? canchas[0]
  const datos = base
    ? aFormulario(base)
    : {
        deporte: 'Pádel', precio: '', monto_senia: '', duracion_turno: '90', hora_apertura: '09:00', hora_cierre: '23:00',
        precio_dinamico: false, precio_desde_hora: '', precio_diferencial: '',
      }
  return { ...datos, nombre: `Cancha ${canchas.length + 1}` }
}

function aPayload(form) {
  return {
    nombre: form.nombre.trim(),
    deporte: form.deporte.trim(),
    precio: form.precio,
    monto_senia: form.monto_senia,
    duracion_turno: Number(form.duracion_turno),
    hora_apertura: `${form.hora_apertura}:00`,
    hora_cierre: `${form.hora_cierre}:00`,
    // Deshabilitado = los dos en null (así se borra en el backend).
    precio_desde_hora: form.precio_dinamico ? `${form.precio_desde_hora}:00` : null,
    precio_diferencial: form.precio_dinamico ? form.precio_diferencial : null,
  }
}

function CourtForm({ inicial, deportes, nueva, ocupado, error, onSubmit, onCancel, onToggleActiva, activa }) {
  const [form, setForm] = useState(inicial)
  const horas = horasDeGrilla(form.hora_apertura, form.hora_cierre, Number(form.duracion_turno))
  const cambios = nueva || CAMPOS.some((campo) => form[campo] !== inicial[campo]) || cambioPrecioDinamico(form, inicial)
  const cambiar = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))
  // "A partir de" ofrece los inicios de turno sin el primero (sería un precio único).
  const horasDesde = horas.slice(1)
  const desdeValido = horasDesde.includes(form.precio_desde_hora)
  const sugerencias = [...new Set([...deportes, ...DEPORTES_SUGERIDOS])]

  return (
    <form
      className="cfg-cancha-form"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(aPayload(form))
      }}
    >
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Nombre</span>
        <input className="cfg-input" name="nombre" value={form.nombre} onChange={cambiar} maxLength={100} required autoFocus={nueva} />
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Deporte</span>
        <input className="cfg-input" name="deporte" value={form.deporte} onChange={cambiar} maxLength={50} list="cfg-deportes" required />
        <datalist id="cfg-deportes">
          {sugerencias.map((d) => <option key={d} value={d} />)}
        </datalist>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Precio por turno</span>
        <div className="cfg-campo">
          <span className="cfg-campo-unidad">$</span>
          <input className="cfg-input cfg-mono" name="precio" type="number" min="1" step="any" value={form.precio} onChange={cambiar} required />
        </div>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Seña</span>
        <div className="cfg-campo">
          <span className="cfg-campo-unidad">$</span>
          <input className="cfg-input cfg-mono" name="monto_senia" type="number" min="0" step="any" value={form.monto_senia} onChange={cambiar} placeholder="0 = sin seña" title="Con 0 la cancha no pide seña y las reservas quedan confirmadas al hacerse." required />
        </div>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Apertura</span>
        <input className="cfg-input cfg-mono" name="hora_apertura" type="time" value={form.hora_apertura} onChange={cambiar} required />
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Cierre</span>
        <input className="cfg-input cfg-mono" name="hora_cierre" type="time" value={form.hora_cierre} onChange={cambiar} required />
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Duración del turno</span>
        <div className="cfg-campo">
          <input className="cfg-input cfg-mono" name="duracion_turno" type="number" min="30" max="240" step="5" value={form.duracion_turno} onChange={cambiar} required />
          <span className="cfg-campo-unidad">min</span>
        </div>
      </label>

      <div className="cfg-cancha-dinamico">
        <Switch
          checked={form.precio_dinamico}
          onChange={(valor) => setForm((f) => ({ ...f, precio_dinamico: valor }))}
          title="Cobrá otro precio por turno a partir de un horario. La seña no cambia."
        >
          Precio dinámico
        </Switch>
        {form.precio_dinamico && (
          <div className="cfg-cancha-dinamico-campos">
            <label className="cfg-campo-vertical">
              <span className="cfg-label">A partir de</span>
              <select className="cfg-input cfg-mono" name="precio_desde_hora" value={desdeValido ? form.precio_desde_hora : ''} onChange={cambiar} required>
                <option value="">Elegí</option>
                {horasDesde.map((hora) => <option key={hora} value={hora}>{hora}</option>)}
              </select>
            </label>
            <label className="cfg-campo-vertical">
              <span className="cfg-label">Precio desde ese horario</span>
              <div className="cfg-campo">
                <span className="cfg-campo-unidad">$</span>
                <input className="cfg-input cfg-mono" name="precio_diferencial" type="number" min="1" step="any" value={form.precio_diferencial} onChange={cambiar} required />
              </div>
            </label>
            <p className="cfg-cancha-dinamico-ayuda">
              {horasDesde.length === 0
                ? 'Con estos horarios hay un solo turno por día: no hace falta un segundo precio.'
                : form.precio_desde_hora && !desdeValido
                  ? `${form.precio_desde_hora} ya no es el inicio de un turno con estos horarios. Elegí otra hora.`
                  : 'Cada turno cobra según su hora de inicio. La seña es la misma en todos los horarios.'}
            </p>
          </div>
        )}
      </div>

      <div className="cfg-cancha-vista">
        <p className="cfg-vista-titulo">
          {horas.length ? `${horas.length} turnos por día` : 'Con estos horarios no entra ningún turno'}
          {horas.length > 0 && <span className="cfg-cancha-tenue"> · si cierra después de medianoche, poné la hora del día siguiente</span>}
        </p>
        {horas.length > 0 && (
          <ul className="cfg-vista-horas" aria-label="Horarios de inicio de los turnos">
            {horas.map((hora) => <li key={hora} className="cfg-mono">{hora}</li>)}
          </ul>
        )}
      </div>

      {error && <p className="cfg-error cfg-cancha-error" role="alert">{error}</p>}

      <div className="cfg-cancha-acciones">
        {!nueva && (
          <Button2 className={`${activa ? 'btn2-peligro' : 'btn2-sec'} cfg-btn cfg-cancha-alternar`} onClick={onToggleActiva} disabled={ocupado}>
            {activa ? 'Desactivar cancha' : 'Reactivar cancha'}
          </Button2>
        )}
        <Button2 className="btn2-sec cfg-btn" onClick={onCancel} disabled={ocupado}>Cancelar</Button2>
        <Button2 type="submit" className="btn2-primary cfg-btn" disabled={ocupado || !cambios || horas.length === 0}>
          {ocupado ? 'Guardando…' : nueva ? 'Agregar cancha' : 'Guardar cambios'}
        </Button2>
      </div>
    </form>
  )
}

function FilaCancha({ cancha, onEditar }) {
  return (
    <li className={`cfg-cancha ${cancha.activo ? '' : 'inactiva'}`}>
      <div className="cfg-cancha-info">
        <span className="cfg-cancha-nombre">
          {cancha.nombre}
          <span className="cfg-cancha-deporte">{cancha.deporte}</span>
          {!cancha.activo && <span className="cfg-cancha-estado">Desactivada</span>}
        </span>
        <span className="cfg-cancha-detalle cfg-mono">
          {formatoPrecio(cancha.precio)}
          {tienePrecioDinamico(cancha) && ` · ${formatoPrecio(cancha.precio_diferencial)} desde ${horaCorta(cancha.precio_desde_hora)}`}
          {' '}· seña {formatoPrecio(cancha.monto_senia)} · {horaCorta(cancha.hora_apertura)}–{horaCorta(cancha.hora_cierre)} · turnos de {duracionLegible(cancha.duracion_turno)}
        </span>
      </div>
      <Button2 className="btn2-sec cfg-btn" onClick={onEditar} aria-label={`Editar ${cancha.nombre}`}>
        <Pencil size={13} aria-hidden="true" /> Editar
      </Button2>
    </li>
  )
}

/**
 * Canchas del club: cada una con su deporte, precio, seña y horarios.
 * Se guardan de a una, aparte del resto de la configuración.
 */
function CourtsSection({ canchas, onGuardar }) {
  const [editando, setEditando] = useState(null) // id de la cancha o 'nueva'
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const deportes = [...new Set(canchas.map((c) => c.deporte))]

  async function guardar(id, body) {
    setOcupado(true)
    setError('')
    try {
      await onGuardar(id, body)
      setEditando(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  function abrir(id) {
    setError('')
    setEditando(id)
  }

  return (
    <section className="cfg-panel cfg-panel-canchas">
      <header className="cfg-panel-cabecera cfg-panel-cabecera-accion">
        <div>
          <h2 className="cfg-panel-titulo">Canchas</h2>
          <p className="cfg-panel-descripcion">
            Cada cancha tiene su deporte, precio, seña y horarios. Los cambios se aplican a las reservas nuevas; las que ya existen conservan sus importes.
          </p>
        </div>
        {editando !== 'nueva' && (
          <Button2 className="btn2-sec cfg-btn" onClick={() => abrir('nueva')}>
            <Plus size={14} aria-hidden="true" /> Agregar
          </Button2>
        )}
      </header>

      {editando === 'nueva' && (
        <CourtForm
          inicial={formularioNuevo(canchas)}
          deportes={deportes}
          nueva
          ocupado={ocupado}
          error={error}
          onSubmit={(body) => guardar(null, body)}
          onCancel={() => setEditando(null)}
        />
      )}

      <ul className="cfg-canchas">
        {canchas.map((cancha) =>
          editando === cancha.id ? (
            <li key={cancha.id} className="cfg-cancha editando">
              <CourtForm
                inicial={aFormulario(cancha)}
                deportes={deportes}
                activa={cancha.activo}
                ocupado={ocupado}
                error={error}
                onSubmit={(body) => guardar(cancha.id, body)}
                onCancel={() => setEditando(null)}
                onToggleActiva={() => guardar(cancha.id, { activo: !cancha.activo })}
              />
            </li>
          ) : (
            <FilaCancha key={cancha.id} cancha={cancha} onEditar={() => abrir(cancha.id)} />
          ),
        )}
      </ul>
    </section>
  )
}

export default CourtsSection
