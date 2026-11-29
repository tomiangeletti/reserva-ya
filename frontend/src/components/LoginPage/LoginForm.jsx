import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Eye, EyeOff, Lock, User } from 'lucide-react'

import Button2 from '../ui/button-2'

function LoginForm({ username, password, recordar, error, loading, onUsernameChange, onPasswordChange, onRecordarChange, onSubmit }) {
  const [visible, setVisible] = useState(false)

  return (
    <form className="lf" onSubmit={onSubmit}>
      <div className="lf-campo">
        <label className="lf-label" htmlFor="login-usuario">Usuario</label>
        <div className="lf-entrada">
          <User className="lf-icono" size={16} aria-hidden="true" />
          <input
            id="login-usuario"
            className="lf-input"
            value={username}
            onChange={(e) => onUsernameChange(e.target.value)}
            placeholder="admin"
            autoComplete="username"
            autoFocus
            required
          />
        </div>
      </div>

      <div className="lf-campo">
        <label className="lf-label" htmlFor="login-password">Contraseña</label>
        <div className="lf-entrada">
          <Lock className="lf-icono" size={16} aria-hidden="true" />
          <input
            id="login-password"
            className="lf-input lf-input-password"
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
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

      <div className="lf-fila">
        <label className="lf-recordar" title="Si lo destildás, la sesión se cierra al cerrar el navegador">
          <input type="checkbox" checked={recordar} onChange={(e) => onRecordarChange(e.target.checked)} />
          <span className="lf-check" aria-hidden="true"><Check size={12} strokeWidth={3} /></span>
          Recordarme
        </label>
        <Link className="lf-olvide" to="/recuperar-password">¿Olvidaste tu contraseña?</Link>
      </div>

      {error && <p className="lf-error" role="alert">{error}</p>}

      <Button2 type="submit" className="btn2-primary btn2-destello lf-boton" disabled={loading}>
        {loading ? 'Ingresando…' : 'Ingresar'}
      </Button2>
    </form>
  )
}

export default LoginForm
