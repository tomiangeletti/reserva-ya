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

function ClubSettingsForm({ form, onChange }) {
  return (
    <>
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
        <Ajuste etiqueta="Adicional pelotas" ayuda="Se suma al total que ve el jugador, en todas las canchas." htmlFor="cfg-pelotas">
          <CampoConUnidad id="cfg-pelotas" prefijo="$" name="adicional_pelotas" type="number" min="0" step="100" value={form.adicional_pelotas} onChange={onChange} required />
        </Ajuste>
      </Panel>
    </>
  )
}

export default ClubSettingsForm
