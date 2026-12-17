import { useRef, useState } from 'react'
import { ImageUp, Trash2 } from 'lucide-react'

import ClubLogo from '../ui/club-logo'
import Button2 from '../ui/button-2'

const TAMANIO_MAXIMO = 2 * 1024 * 1024
const TIPOS = ['image/png', 'image/jpeg', 'image/webp']

/**
 * Logo del club: se sube y se quita al instante, aparte del resto de la
 * configuración. El backend lo recorta, lo achica y lo convierte a WebP.
 */
function LogoSection({ club, onSubir, onQuitar }) {
  const input = useRef(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [preguntando, setPreguntando] = useState(false)
  const logo = club?.logo_url

  async function ejecutar(accion) {
    setOcupado(true)
    setError('')
    try {
      await accion()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
      setPreguntando(false)
    }
  }

  function elegir(e) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    if (!TIPOS.includes(archivo.type)) {
      setError('Formato no admitido. Subí un PNG, JPG o WebP.')
      return
    }
    if (archivo.size > TAMANIO_MAXIMO) {
      setError('El logo puede pesar hasta 2 MB.')
      return
    }
    ejecutar(() => onSubir(archivo))
  }

  return (
    <section className="cfg-panel cfg-panel-logo">
      <header className="cfg-panel-cabecera">
        <h2 className="cfg-panel-titulo">Logo del club</h2>
        <p className="cfg-panel-descripcion">
          Aparece en la página de reservas y en este panel. PNG, JPG o WebP de hasta 2 MB; mejor con fondo transparente.
        </p>
      </header>

      <div className="cfg-logo">
        <div className={`cfg-logo-vista ${logo ? '' : 'vacia'}`}>
          <ClubLogo
            url={logo}
            nombre={club?.club_nombre}
            className="cfg-logo-img"
            alternativa={<span className="cfg-logo-vacio">Sin logo</span>}
          />
        </div>

        <div className="cfg-logo-acciones">
          <input ref={input} type="file" accept={TIPOS.join(',')} onChange={elegir} hidden />
          {preguntando ? (
            <>
              <span className="cfg-pregunta">¿Quitar el logo?</span>
              <Button2 className="btn2-sec cfg-btn" onClick={() => setPreguntando(false)} disabled={ocupado}>No</Button2>
              <Button2 className="btn2-peligro cfg-btn" onClick={() => ejecutar(onQuitar)} disabled={ocupado}>Sí, quitar</Button2>
            </>
          ) : (
            <>
              <Button2 className="btn2-sec cfg-btn" onClick={() => input.current?.click()} disabled={ocupado}>
                <ImageUp size={14} aria-hidden="true" />
                {ocupado ? 'Subiendo…' : logo ? 'Cambiar logo' : 'Subir logo'}
              </Button2>
              {logo && (
                <Button2 className="btn2-sec cfg-btn" onClick={() => setPreguntando(true)} disabled={ocupado} aria-label="Quitar logo">
                  <Trash2 size={14} aria-hidden="true" /> Quitar
                </Button2>
              )}
            </>
          )}
        </div>
        {error && <p className="cfg-error cfg-logo-error" role="alert">{error}</p>}
      </div>
    </section>
  )
}

export default LogoSection
