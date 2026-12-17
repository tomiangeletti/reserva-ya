import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

import { useAuth } from '../../api/auth'
import { apiFetch } from '../../api/client'
import { useClub } from '../../api/club'
import LoginForm from '../../components/LoginPage/LoginForm'
import LoginCardSection from '../../components/ui/login-signup'
import './LoginPage.css'
import ClubLogo from '../../components/ui/club-logo'

function LoginPage() {
  const { isAuthenticated, login } = useAuth()
  const navigate = useNavigate()
  const club = useClub()
  const nombre = club?.club_nombre || 'Reservas ya'

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [recordar, setRecordar] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/admin" replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: { username: username.trim(), password },
      })
      login(data.access_token, recordar)
      navigate('/admin', { replace: true })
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
          <ClubLogo
            url={club?.logo_url}
            nombre={nombre}
            className="login-logo-club"
            alternativa={<img className="login-logo" src="/favicon-ry.svg" alt="" />}
          />
          {nombre}
        </>
      )}
      accion={(
        <Link className="login-ir" to="/reservar">
          Página de reservas
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
      titulo="Ingresá al panel"
      descripcion={`Reservas, canchas y señas de ${nombre}, en un solo lugar.`}
      pie={<span>Reservas ya</span>}
    >
      <LoginForm
        username={username}
        password={password}
        recordar={recordar}
        error={error}
        loading={loading}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onRecordarChange={setRecordar}
        onSubmit={handleSubmit}
      />
    </LoginCardSection>
  )
}

export default LoginPage
