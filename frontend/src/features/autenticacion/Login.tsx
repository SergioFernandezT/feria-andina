import { useState, type FormEvent } from "react"
import type { CredencialesLogin } from "./autenticacionApi"
import styles from "./Login.module.css"

interface LoginProps {
  error: string | null
  isSubmitting: boolean
  onSubmit: (credenciales: CredencialesLogin) => Promise<void>
}

export const Login = ({ error, isSubmitting, onSubmit }: LoginProps) => {
  const [email, setEmail] = useState("")
  const [contrasena, setContrasena] = useState("")
  const [mostrarContrasena, setMostrarContrasena] = useState(false)

  const enviarFormulario = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    void onSubmit({ email: email.trim(), contrasena })
  }

  return (
    <section className={styles.card} aria-labelledby="login-title">
      <div className={styles.introduccion}>
        <p className={styles.eyebrow}>Tu espacio de trabajo</p>
        <h1 id="login-title">Qué bueno verte</h1>
        <p className={styles.descripcion}>
          Ingresá tus datos para continuar.
        </p>
      </div>

      <form className={styles.formulario} onSubmit={enviarFormulario}>
        <div className={styles.campo}>
          <label htmlFor="email">Correo electrónico</label>
          <input
            autoComplete="email"
            className={styles.input}
            id="email"
            name="email"
            onChange={evento => setEmail(evento.target.value)}
            placeholder="nombre@cooperativa.org"
            required
            type="email"
            value={email}
          />
        </div>

        <div className={styles.campo}>
          <label htmlFor="contrasena">Contraseña</label>
          <div className={styles.contrasenaContenedor}>
            <input
              autoComplete="current-password"
              className={styles.input}
              id="contrasena"
              maxLength={128}
              name="contrasena"
              onChange={evento => setContrasena(evento.target.value)}
              required
              type={mostrarContrasena ? "text" : "password"}
              value={contrasena}
            />
            <button
              aria-label={mostrarContrasena ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={mostrarContrasena}
              className={styles.botonVisibilidad}
              onClick={() => setMostrarContrasena(!mostrarContrasena)}
              type="button"
            >
              {mostrarContrasena ? "Ocultar" : "Mostrar"}
            </button>
          </div>
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button
          className={styles.botonEnviar}
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <p className={styles.ayuda}>
        ¿Necesitás ayuda? Contactá a la persona administradora de tu cooperativa.
      </p>
    </section>
  )
}
