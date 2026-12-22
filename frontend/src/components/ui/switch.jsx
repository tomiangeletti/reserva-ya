import './switch.css'

/**
 * Interruptor habilitado/deshabilitado (botón con role="switch").
 * `checked` y `onChange(nuevoValor)` lo controlan desde afuera; `children` es la etiqueta.
 */
function Switch({ checked, onChange, disabled, children, className = '', ...props }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`switch ${checked ? 'activo' : ''} ${className}`.trim()}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      {...props}
    >
      <span className="switch-pista" aria-hidden="true">
        <span className="switch-perilla" />
      </span>
      {children && <span className="switch-etiqueta">{children}</span>}
    </button>
  )
}

export default Switch
