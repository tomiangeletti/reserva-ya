import { useState } from 'react'
import { MailCheck } from 'lucide-react'

import { apiFetch } from '../../api/client'
import Button2 from '../../components/ui/button-2'
import './CambiarPasswordPage.css'

const PASOS = [
  'Ingresá el email del administrador del club.',
  'Te llega un enlace por correo. Vence a los 10 minutos.',
  'Abrilo y elegí la nueva contraseña, de al menos 8 caracteres.',
]

/**
 * Cambio de contraseña desde el panel. El backend no tiene un cambio con la
 * sesión iniciada: usa el mismo enlace por email que "Recuperar contraseña".
 */
function CambiarPasswordPage() {
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviadoA, setEnviadoA] = useState('')
  const [error, setError] = useState('')

  async function enviar(e) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await apiFetch('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setEnviadoA(email.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pwd">
      <header className="pwd-cabecera">
        <h1 className="pwd-titulo">Cambiar contraseña</h1>
        <p className="pwd-ayuda">Por seguridad, el cambio se confirma con un enlace que te llega al email del administrador.</p>
      </header>

      <section className="pwd-panel">
        <ol className="pwd-pasos">
          {PASOS.map((paso, i) => (
            <li key={paso} className={`pwd-paso ${enviadoA && i === 0 ? 'hecho' : ''} ${enviadoA && i === 1 ? 'actual' : ''}`}>
              <span className="pwd-paso-numero">{i + 1}</span>
              <span>{paso}</span>
            </li>
          ))}
        </ol>

        {enviadoA ? (
          <div className="pwd-enviado" role="status">
            <MailCheck size={18} aria-hidden="true" />
            <div>
              <p className="pwd-enviado-titulo">Revisá tu correo</p>
              <p className="pwd-enviado-texto">
                Si <span className="pwd-mono">{enviadoA}</span> es el email del administrador, te enviamos el enlace. Si no aparece en unos minutos, mirá en spam.
              </p>
              <button type="button" className="pwd-link" onClick={() => setEnviadoA('')}>Usar otro email o enviar de nuevo</button>
            </div>
          </div>
        ) : (
          <form className="pwd-form" onSubmit={enviar}>
            <label className="pwd-campo">
              <span className="pwd-label">Email del administrador</span>
              <input
                className="pwd-input"
                type="email"
                autoComplete="email"
                placeholder="admin@tuclub.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </label>
            {error && <p className="pwd-error" role="alert">{error}</p>}
            <div className="pwd-acciones">
              <Button2 type="submit" className="btn2-primary" disabled={enviando || !email.trim()}>
                {enviando ? 'Enviando…' : 'Enviar enlace'}
              </Button2>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export default CambiarPasswordPage
