import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail } from 'lucide-react'

import { useAuth } from '../../api/auth'
import { apiFetch } from '../../api/client'
import Button2 from '../../components/ui/button-2'
import LoginCardSection from '../../components/ui/login-signup'
import '../admin/LoginPage.css'

function PlataformaLoginPage() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await apiFetch('/plataforma/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
        token: null,
      })
      // Sin "recordarme": la sesión del panel termina al cerrar el navegador.
      login(data.access_token, false)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message || 'No pudimos iniciar sesión. Probá de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <LoginCardSection
      marca={(
        <>
          <img className="login-logo" src="/favicon-ry.svg" alt="" />
          Reservas ya
        </>
      )}
      titulo="Panel de la plataforma"
      descripcion="Acceso interno para gestionar clubes y suscripciones."
      pie={<span>Uso interno</span>}
    >
      <form className="lf" onSubmit={handleSubmit}>
        <div className="lf-campo">
          <label className="lf-label" htmlFor="pl-email">Email</label>
          <div className="lf-entrada">
            <Mail className="lf-icono" size={16} aria-hidden="true" />
            <input
              id="pl-email"
              className="lf-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </div>
        </div>

        <div className="lf-campo">
          <label className="lf-label" htmlFor="pl-password">Contraseña</label>
          <div className="lf-entrada">
            <Lock className="lf-icono" size={16} aria-hidden="true" />
            <input
              id="pl-password"
              className="lf-input lf-input-password"
              type={visible ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="lf-ver"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error && <p className="lf-error" role="alert">{error}</p>}

        <Button2 type="submit" className="btn2-primary btn2-destello lf-boton" disabled={loading}>
          {loading ? 'Ingresando…' : 'Ingresar'}
        </Button2>
      </form>
    </LoginCardSection>
  )
}

export default PlataformaLoginPage
