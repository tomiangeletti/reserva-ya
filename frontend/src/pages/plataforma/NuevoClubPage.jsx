import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Copy, TriangleAlert } from 'lucide-react'

import { dominioClubes, sugerirSubdominio, useApiPlataforma } from '../../components/PlataformaPage/formato'
import Button2 from '../../components/ui/button-2'

const DURACIONES = [60, 90, 120]
const VACIO = {
  nombre: '',
  subdominio: '',
  admin_username: 'admin',
  admin_email: '',
  plan: 'FREE',
  canchas: 3,
  duracion_turno: 90,
}

function NuevoClubPage() {
  const api = useApiPlataforma()
  const navigate = useNavigate()
  const [form, setForm] = useState(VACIO)
  const [subdominioEditado, setSubdominioEditado] = useState(false)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [creado, setCreado] = useState(null)

  function cambiar(campo, valor) {
    setForm((f) => {
      const nuevo = { ...f, [campo]: valor }
      if (campo === 'nombre' && !subdominioEditado) nuevo.subdominio = sugerirSubdominio(valor)
      return nuevo
    })
  }

  async function crear(e) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const data = await api('/clubes', {
        method: 'POST',
        body: { ...form, canchas: Number(form.canchas) },
      })
      setCreado(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  if (creado) {
    return (
      <Credenciales
        creado={creado}
        onVer={() => navigate(`/clubes/${creado.club.id}`)}
        onOtro={() => {
          setCreado(null)
          setForm(VACIO)
          setSubdominioEditado(false)
        }}
      />
    )
  }

  return (
    <div className="pl pl-angosto">
      <Link className="pl-volver" to="/">
        <ArrowLeft size={14} aria-hidden="true" />
        Clubes
      </Link>

      <header className="pl-cabecera">
        <h1 className="pl-titulo">Nuevo club</h1>
        <p className="pl-ayuda">
          Crea el club con sus canchas y el usuario administrador. Dirección, alias, precios y horarios los completa el club
          desde su panel.
        </p>
      </header>

      {error && <p className="pl-error" role="alert">{error}</p>}

      <form className="pl-panel pl-form" onSubmit={crear}>
        <Campo id="nc-nombre" label="Nombre del club">
          <input
            id="nc-nombre"
            className="pl-input"
            value={form.nombre}
            onChange={(e) => cambiar('nombre', e.target.value)}
            maxLength={150}
            placeholder="Club Las Palmas"
            autoFocus
            required
          />
        </Campo>

        <Campo id="nc-sub" label="Subdominio" ayuda="Minúsculas, números y guiones. No se puede cambiar después.">
          <div className="pl-input-sufijo">
            <input
              id="nc-sub"
              className="pl-input pl-mono"
              value={form.subdominio}
              onChange={(e) => {
                setSubdominioEditado(true)
                cambiar('subdominio', e.target.value.toLowerCase())
              }}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={80}
              placeholder="las-palmas"
              required
            />
            <span className="pl-sufijo pl-mono">.{dominioClubes()}</span>
          </div>
        </Campo>

        <div className="pl-form-fila">
          <Campo id="nc-user" label="Usuario del administrador">
            <input
              id="nc-user"
              className="pl-input pl-mono"
              value={form.admin_username}
              onChange={(e) => cambiar('admin_username', e.target.value)}
              minLength={3}
              maxLength={50}
              required
            />
          </Campo>
          <Campo id="nc-email" label="Email del administrador" ayuda="Para recuperar la contraseña.">
            <input
              id="nc-email"
              className="pl-input"
              type="email"
              value={form.admin_email}
              onChange={(e) => cambiar('admin_email', e.target.value)}
              placeholder="dueno@club.com"
              required
            />
          </Campo>
        </div>

        <div className="pl-form-fila">
          <Campo id="nc-plan" label="Plan">
            <Segmentos
              opciones={[
                { valor: 'FREE', label: 'Free (14 días)' },
                { valor: 'BASICO', label: 'Básico' },
              ]}
              valor={form.plan}
              onChange={(v) => cambiar('plan', v)}
              etiqueta="Plan"
            />
          </Campo>
          <Campo id="nc-duracion" label="Duración del turno">
            <Segmentos
              opciones={DURACIONES.map((d) => ({ valor: d, label: `${d} min` }))}
              valor={form.duracion_turno}
              onChange={(v) => cambiar('duracion_turno', v)}
              etiqueta="Duración del turno"
            />
          </Campo>
          <Campo id="nc-canchas" label="Canchas">
            <input
              id="nc-canchas"
              className="pl-input pl-input-corto pl-mono"
              type="number"
              min={1}
              max={50}
              value={form.canchas}
              onChange={(e) => cambiar('canchas', e.target.value)}
              required
            />
          </Campo>
        </div>

        <div className="pl-form-pie">
          <Button2 type="submit" className="btn2-primary" disabled={enviando}>
            {enviando ? 'Creando…' : 'Crear club'}
          </Button2>
        </div>
      </form>
    </div>
  )
}

function Campo({ id, label, ayuda, children }) {
  return (
    <div className="pl-campo">
      <label className="pl-campo-label" htmlFor={id}>{label}</label>
      {children}
      {ayuda && <p className="pl-campo-ayuda">{ayuda}</p>}
    </div>
  )
}

function Segmentos({ opciones, valor, onChange, etiqueta }) {
  return (
    <div className="pl-segmentos" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          className={`pl-segmento${valor === o.valor ? ' activo' : ''}`}
          onClick={() => onChange(o.valor)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Datos de acceso del club recién creado. La contraseña no se vuelve a mostrar. */
function Credenciales({ creado, onVer, onOtro }) {
  const { club, password_temporal: password } = creado
  const [copiado, setCopiado] = useState(false)
  const panel = `${club.url}/admin`
  const mensaje = [
    `¡Hola! Ya está listo el sistema de reservas de ${club.nombre}.`,
    '',
    `Página de reservas: ${club.url}/reservar`,
    `Panel del club: ${panel}`,
    `Usuario: ${club.admin_username}`,
    `Contraseña: ${password}`,
    '',
    'Te recomendamos cambiar la contraseña desde el panel, en "Cambiar contraseña".',
  ].join('\n')

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <div className="pl pl-angosto">
      <header className="pl-cabecera">
        <h1 className="pl-titulo">{club.nombre} ya está creado</h1>
        <p className="pl-ayuda">Pasale estos datos al dueño del club para que entre a su panel.</p>
      </header>

      <section className="pl-panel">
        <div className="pl-dato">
          <span className="pl-dato-label">Panel del club</span>
          <a className="pl-dato-valor pl-mono" href={panel} target="_blank" rel="noreferrer">{panel.replace(/^https?:\/\//, '')}</a>
        </div>
        <div className="pl-dato">
          <span className="pl-dato-label">Usuario</span>
          <span className="pl-dato-valor pl-mono">{club.admin_username}</span>
        </div>
        <div className="pl-dato">
          <span className="pl-dato-label">Contraseña temporal</span>
          <span className="pl-dato-valor pl-mono pl-password">{password}</span>
        </div>
        <p className="pl-advertencia">
          <TriangleAlert size={16} aria-hidden="true" />
          La contraseña no se vuelve a mostrar. Si se pierde, el dueño puede recuperarla por email desde el login del club.
        </p>
        <div className="pl-form-pie">
          <Button2 className="btn2-primary" onClick={copiar}>
            {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copiado ? 'Copiado' : 'Copiar mensaje para enviar'}
          </Button2>
          <Button2 className="btn2-sec" onClick={onVer}>Ver club</Button2>
          <Button2 className="btn2-sec" onClick={onOtro}>Crear otro</Button2>
        </div>
      </section>
    </div>
  )
}

export default NuevoClubPage
