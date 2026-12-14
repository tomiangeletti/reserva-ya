import { useState } from 'react'
import { Plus } from 'lucide-react'

import Button2 from '../ui/button-2'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
// Orden de la semana empezando en lunes.
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]

/** "Lunes" → "Lunes", "Sábado" → "Sábados". */
function plural(dia) {
  return dia.endsWith('s') ? dia : `${dia}s`
}

function FixedTurnForm({ form, canchas, horas, finales, cierreEsMedianoche, onChange, onSubmit, onCancel }) {
  // Fines posibles: el final de cada turno desde el elegido en adelante.
  const desde = horas.indexOf(form.hora_desde)
  const opcionesHasta = desde < 0 ? [] : finales.slice(desde)
  if (desde >= 0 && cierreEsMedianoche && !opcionesHasta.includes('00:00')) opcionesHasta.push('00:00')
  const listo = form.nombre.trim() && form.hora_desde && form.hora_hasta

  return (
    <form className="cfg-turno-form" onSubmit={onSubmit}>
      <label className="cfg-campo-vertical cfg-campo-ancho">
        <span className="cfg-label">A nombre de</span>
        <input className="cfg-input" value={form.nombre} onChange={(e) => onChange({ nombre: e.target.value })} placeholder="Liga de los martes" required autoFocus />
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Cancha</span>
        <select className="cfg-input" value={form.cancha_id} onChange={(e) => onChange({ cancha_id: e.target.value })} required>
          {canchas.filter((cancha) => cancha.activo).map((cancha) => <option key={cancha.id} value={cancha.id}>{cancha.nombre} · {cancha.deporte}</option>)}
        </select>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Día</span>
        <select className="cfg-input" value={form.dia_semana} onChange={(e) => onChange({ dia_semana: e.target.value })}>
          {ORDEN_DIAS.map((dia) => <option key={dia} value={dia}>{DIAS[dia]}</option>)}
        </select>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Desde</span>
        <select className="cfg-input cfg-mono" value={form.hora_desde} onChange={(e) => onChange({ hora_desde: e.target.value })} required>
          <option value="">Elegí</option>
          {horas.map((hora) => <option key={hora} value={hora}>{hora}</option>)}
        </select>
      </label>
      <label className="cfg-campo-vertical">
        <span className="cfg-label">Hasta</span>
        <select className="cfg-input cfg-mono" value={form.hora_hasta} onChange={(e) => onChange({ hora_hasta: e.target.value })} required disabled={!form.hora_desde}>
          <option value="">Elegí</option>
          {opcionesHasta.map((hora) => <option key={hora} value={hora}>{hora}</option>)}
        </select>
      </label>
      <div className="cfg-turno-form-acciones">
        <Button2 className="btn2-sec" onClick={onCancel}>Cancelar</Button2>
        <Button2 type="submit" className="btn2-primary" disabled={!listo}>Guardar turno fijo</Button2>
      </div>
    </form>
  )
}

function FilaTurno({ turno, cancha, onToggleTurno, onDeleteTurno }) {
  const [preguntando, setPreguntando] = useState(false)
  return (
    <li className={`cfg-turno ${turno.activo ? '' : 'liberado'}`}>
      <span className="cfg-turno-punto" aria-hidden="true" />
      <div className="cfg-turno-info">
        <span className="cfg-turno-nombre">{turno.nombre || 'Sin nombre'}</span>
        <span className="cfg-turno-detalle">
          {plural(DIAS[turno.dia_semana])}, <span className="cfg-mono">{turno.hora_inicio.slice(0, 5)} a {turno.hora_fin ? turno.hora_fin.slice(0, 5) : '?'}</span>, {cancha?.nombre ?? 'cancha eliminada'}
        </span>
      </div>
      <span className="cfg-turno-estado">{turno.activo ? 'Activo' : 'Liberado'}</span>
      <div className="cfg-turno-acciones">
        {preguntando ? (
          <>
            <span className="cfg-pregunta">¿Eliminarlo para siempre?</span>
            <Button2 className="btn2-sec cfg-btn" onClick={() => setPreguntando(false)}>No</Button2>
            <Button2 className="btn2-peligro cfg-btn" onClick={() => { setPreguntando(false); onDeleteTurno(turno.id) }}>Sí, eliminar</Button2>
          </>
        ) : (
          <>
            <Button2 className="btn2-sec cfg-btn" onClick={() => onToggleTurno(turno.id)} title={turno.activo ? 'Libera el horario sin borrar el turno' : undefined}>
              {turno.activo ? 'Liberar' : 'Reactivar'}
            </Button2>
            <Button2 className="btn2-peligro cfg-btn" onClick={() => setPreguntando(true)}>Eliminar</Button2>
          </>
        )}
      </div>
    </li>
  )
}

function FixedTurnsSection({ canchas, turnos, showForm, form, horas, finales, cierreEsMedianoche, onToggleForm, onChange, onSubmit, onToggleTurno, onDeleteTurno }) {
  const ordenados = [...turnos].sort((a, b) =>
    ORDEN_DIAS.indexOf(a.dia_semana) - ORDEN_DIAS.indexOf(b.dia_semana) || a.hora_inicio.localeCompare(b.hora_inicio))

  return (
    <section className="cfg-panel">
      <header className="cfg-panel-cabecera cfg-panel-cabecera-accion">
        <div>
          <h2 className="cfg-panel-titulo">Turnos fijos</h2>
          <p className="cfg-panel-descripcion">Ocupan la cancha todas las semanas en el mismo día y horario. "Liberar" lo pausa sin borrarlo.</p>
        </div>
        {!showForm && (
          <Button2 className="btn2-sec cfg-btn" onClick={onToggleForm}>
            <Plus size={14} aria-hidden="true" /> Agregar
          </Button2>
        )}
      </header>

      {showForm && (
        <FixedTurnForm
          form={form}
          canchas={canchas}
          horas={horas}
          finales={finales}
          cierreEsMedianoche={cierreEsMedianoche}
          onChange={onChange}
          onSubmit={onSubmit}
          onCancel={onToggleForm}
        />
      )}

      {ordenados.length === 0 ? (
        !showForm && <p className="cfg-vacio">Todavía no hay turnos fijos. Agregá uno para reservar un horario todas las semanas.</p>
      ) : (
        <ul className="cfg-turnos">
          {ordenados.map((turno) => (
            <FilaTurno
              key={turno.id}
              turno={turno}
              cancha={canchas.find((item) => item.id === turno.cancha_id)}
              onToggleTurno={onToggleTurno}
              onDeleteTurno={onDeleteTurno}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

export default FixedTurnsSection
