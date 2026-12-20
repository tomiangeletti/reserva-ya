import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react'

import Button2 from '../ui/button-2'

const MAXIMO_FOTOS = 5
const TAMANIO_MAXIMO = 10 * 1024 * 1024
const TIPOS = ['image/jpeg', 'image/png', 'image/webp']

/**
 * Fotos del club (hasta 5) que ve el jugador en /reservar. Cada cambio se
 * guarda al instante, como el logo. La primera foto es la portada.
 *
 * `fotos` es null mientras se cargan. `onSubir`, `onBorrar` y `onMover`
 * devuelven una promesa y lanzan un error con el mensaje para mostrar.
 */
function FotosSection({ fotos, errorCarga, nombreClub, onSubir, onBorrar, onMover }) {
  const input = useRef(null)
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState('')
  const [borrando, setBorrando] = useState(null)

  const cargando = fotos === null && !errorCarga
  const cantidad = fotos?.length ?? 0
  const lleno = cantidad >= MAXIMO_FOTOS
  const bloqueado = Boolean(ocupado) || fotos === null

  async function ejecutar(estado, accion) {
    setOcupado(estado)
    setError('')
    try {
      await accion()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado('')
      setBorrando(null)
    }
  }

  function elegir(e) {
    const archivos = [...(e.target.files ?? [])]
    e.target.value = ''
    if (archivos.length === 0) return
    if (archivos.some((archivo) => !TIPOS.includes(archivo.type))) {
      setError('Formato no admitido. Subí un JPG, PNG o WebP.')
      return
    }
    if (archivos.some((archivo) => archivo.size > TAMANIO_MAXIMO)) {
      setError('Cada foto puede pesar hasta 10 MB.')
      return
    }
    const lugares = MAXIMO_FOTOS - cantidad
    const aSubir = archivos.slice(0, lugares)
    ejecutar('subiendo', async () => {
      // De a una: el backend recibe una foto por pedido.
      for (const archivo of aSubir) await onSubir(archivo)
      if (archivos.length > lugares) {
        throw new Error(`Se subieron ${lugares} de ${archivos.length}: el máximo es ${MAXIMO_FOTOS} fotos.`)
      }
    })
  }

  return (
    <section className="cfg-panel cfg-panel-fotos">
      <header className="cfg-panel-cabecera cfg-panel-cabecera-accion">
        <div>
          <h2 className="cfg-panel-titulo">
            Fotos del club <span className="cfg-fotos-contador">{cantidad}/{MAXIMO_FOTOS}</span>
          </h2>
          <p className="cfg-panel-descripcion">
            Aparecen arriba de los horarios en la página de reservas. La primera es la portada; ordenalas con las flechas.
            JPG, PNG o WebP de hasta 10 MB.
          </p>
        </div>
        <input ref={input} type="file" accept={TIPOS.join(',')} multiple onChange={elegir} hidden />
        <Button2
          className="btn2-sec cfg-btn"
          onClick={() => input.current?.click()}
          disabled={bloqueado || lleno}
          title={lleno ? `Llegaste al máximo de ${MAXIMO_FOTOS} fotos. Borrá una para subir otra.` : undefined}
        >
          <ImagePlus size={14} aria-hidden="true" />
          {ocupado === 'subiendo' ? 'Subiendo…' : 'Agregar fotos'}
        </Button2>
      </header>

      {cargando && <div className="cfg-fotos-cargando" aria-busy="true" aria-label="Cargando fotos" />}

      {errorCarga && <p className="cfg-error cfg-fotos-error" role="alert">No se pudieron cargar las fotos: {errorCarga}</p>}

      {fotos && fotos.length === 0 && (
        <button type="button" className="cfg-fotos-vacio" onClick={() => input.current?.click()} disabled={bloqueado}>
          <ImagePlus size={20} aria-hidden="true" />
          <span>Todavía no hay fotos. Subí hasta {MAXIMO_FOTOS} de la cancha o del club.</span>
        </button>
      )}

      {fotos && fotos.length > 0 && (
        <ul className="cfg-fotos">
          {fotos.map((foto, index) => (
            <li key={foto.id} className="cfg-foto">
              <div className="cfg-foto-vista">
                <img src={foto.url} alt={`Foto ${index + 1} de ${nombreClub || 'el club'}`} loading="lazy" />
                {index === 0 && <span className="cfg-foto-portada">Portada</span>}
              </div>
              <div className="cfg-foto-acciones">
                {borrando === foto.id ? (
                  <>
                    <span className="cfg-pregunta">¿Borrar?</span>
                    <Button2 className="btn2-sec cfg-btn cfg-foto-btn" onClick={() => setBorrando(null)} disabled={bloqueado}>No</Button2>
                    <Button2 className="btn2-peligro cfg-btn cfg-foto-btn" onClick={() => ejecutar('borrando', () => onBorrar(foto.id))} disabled={bloqueado}>Sí</Button2>
                  </>
                ) : (
                  <>
                    <Button2
                      className="btn2-sec cfg-btn cfg-foto-btn"
                      onClick={() => ejecutar('moviendo', () => onMover(index, -1))}
                      disabled={bloqueado || index === 0}
                      aria-label={`Mover la foto ${index + 1} a la izquierda`}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                    </Button2>
                    <Button2
                      className="btn2-sec cfg-btn cfg-foto-btn"
                      onClick={() => ejecutar('moviendo', () => onMover(index, 1))}
                      disabled={bloqueado || index === fotos.length - 1}
                      aria-label={`Mover la foto ${index + 1} a la derecha`}
                    >
                      <ArrowRight size={14} aria-hidden="true" />
                    </Button2>
                    <Button2
                      className="btn2-sec cfg-btn cfg-foto-btn cfg-foto-borrar"
                      onClick={() => setBorrando(foto.id)}
                      disabled={bloqueado}
                      aria-label={`Borrar la foto ${index + 1}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </Button2>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="cfg-error cfg-fotos-error" role="alert">{error}</p>}
    </section>
  )
}

export default FotosSection
