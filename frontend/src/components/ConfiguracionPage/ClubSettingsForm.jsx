/** Fila de ajuste: etiqueta y explicación a la izquierda, control a la derecha. */
function Ajuste({ etiqueta, ayuda, htmlFor, children }) {
  return (
    <div className="cfg-ajuste">
      <div className="cfg-ajuste-texto">
        <label className="cfg-ajuste-etiqueta" htmlFor={htmlFor}>{etiqueta}</label>
        {ayuda && <p className="cfg-ajuste-ayuda">{ayuda}</p>}
      </div>
      <div className="cfg-ajuste-control">{children}</div>
    </div>
  )
}

/** Campo con prefijo o sufijo fijo ("$", "min"). */
function CampoConUnidad({ prefijo, sufijo, ...props }) {
  return (
    <div className="cfg-campo">
      {prefijo && <span className="cfg-campo-unidad">{prefijo}</span>}
      <input className="cfg-input cfg-mono" {...props} />
      {sufijo && <span className="cfg-campo-unidad">{sufijo}</span>}
    </div>
  )
}

function Panel({ titulo, descripcion, children }) {
  return (
    <section className="cfg-panel">
      <header className="cfg-panel-cabecera">
        <h2 className="cfg-panel-titulo">{titulo}</h2>
        {descripcion && <p className="cfg-panel-descripcion">{descripcion}</p>}
      </header>
      {children}
    </section>
  )
}

function ClubSettingsForm({ form, horas, onChange }) {
  return (
    <>
      <Panel titulo="Precios y seña" descripcion="Se aplican a las reservas nuevas. Las que ya existen conservan sus importes.">
        <Ajuste etiqueta="Precio por turno" ayuda="Lo que paga el jugador por cada turno." htmlFor="cfg-precio">
          <CampoConUnidad id="cfg-precio" prefijo="$" name="precio_cancha_default" type="number" min="0" step="100" value={form.precio_cancha_default} onChange={onChange} required />
        </Ajuste>
        <Ajuste etiqueta="Seña" ayuda="Lo que se transfiere para confirmar la reserva." htmlFor="cfg-senia">
          <CampoConUnidad id="cfg-senia" prefijo="$" name="monto_senia_default" type="number" min="0" step="100" value={form.monto_senia_default} onChange={onChange} required />
        </Ajuste>
        <Ajuste etiqueta="Adicional pelotas" ayuda="Se suma al total que ve el jugador." htmlFor="cfg-pelotas">
          <CampoConUnidad id="cfg-pelotas" prefijo="$" name="adicional_pelotas" type="number" min="0" step="100" value={form.adicional_pelotas} onChange={onChange} required />
        </Ajuste>
      </Panel>

      <Panel titulo="Horarios" descripcion="Definen los turnos que se ofrecen cada día en todas las canchas.">
        <Ajuste etiqueta="Apertura" htmlFor="cfg-apertura">
          <input id="cfg-apertura" className="cfg-input cfg-mono" name="hora_apertura" type="time" value={form.hora_apertura} onChange={onChange} />
        </Ajuste>
        <Ajuste etiqueta="Cierre" ayuda="Si cierra después de medianoche, poné la hora del día siguiente." htmlFor="cfg-cierre">
          <input id="cfg-cierre" className="cfg-input cfg-mono" name="hora_cierre" type="time" value={form.hora_cierre} onChange={onChange} />
        </Ajuste>
        <Ajuste etiqueta="Duración del turno" ayuda="Entre 30 y 240 minutos, de a 5." htmlFor="cfg-duracion">
          <CampoConUnidad id="cfg-duracion" sufijo="min" name="duracion_turno" type="number" min="30" max="240" step="5" value={form.duracion_turno ?? 90} onChange={onChange} required />
        </Ajuste>
        <div className="cfg-vista">
          <p className="cfg-vista-titulo">
            {horas.length ? `${horas.length} turnos por cancha cada día` : 'Con estos horarios no entra ningún turno'}
          </p>
          {horas.length > 0 && (
            <ul className="cfg-vista-horas" aria-label="Horarios de inicio de los turnos">
              {horas.map((hora) => <li key={hora} className="cfg-mono">{hora}</li>)}
            </ul>
          )}
        </div>
      </Panel>

      <Panel titulo="Datos del club" descripcion="Los ve el jugador al reservar y en la confirmación.">
        <Ajuste etiqueta="Dirección" htmlFor="cfg-direccion">
          <input id="cfg-direccion" className="cfg-input" name="direccion" value={form.direccion} onChange={onChange} />
        </Ajuste>
        <Ajuste etiqueta="Alias de transferencia" ayuda="Adonde el jugador transfiere la seña." htmlFor="cfg-alias">
          <input id="cfg-alias" className="cfg-input cfg-mono" name="alias_transferencia" value={form.alias_transferencia} onChange={onChange} />
        </Ajuste>
        <Ajuste etiqueta="WhatsApp del club" ayuda="Con código de país, sin espacios. El jugador manda acá el comprobante." htmlFor="cfg-whatsapp">
          <input id="cfg-whatsapp" className="cfg-input cfg-mono" name="telefono_whatsapp" type="tel" placeholder="5491100000000" value={form.telefono_whatsapp} onChange={onChange} />
        </Ajuste>
      </Panel>
    </>
  )
}

export default ClubSettingsForm
