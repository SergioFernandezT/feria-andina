import { useEffect, useRef, useState } from "react"
import "./App.css"
import { useAppDispatch, useAppSelector } from "./app/hooks"
import {
  autenticacionApi,
  useCerrarSesionMutation,
  useIniciarSesionMutation,
  useLazyObtenerPerfilQuery,
  useRefrescarSesionMutation,
  type CredencialesLogin,
} from "./features/autenticacion/autenticacionApi"
import {
  restauracionFinalizada,
  sesionCerrada,
  sesionIniciada,
} from "./features/autenticacion/autenticacionSlice"
import { Login } from "./features/autenticacion/Login"
import { vaciarCarrito } from "./features/pedidos/carritoSlice"
import { PedidosComprador } from "./features/pedidos/PedidosComprador"
import { pedidosApi } from "./features/pedidos/pedidosApi"
import { PedidosCooperativa } from "./features/pedidos/PedidosCooperativa"
import { Productos } from "./features/productos/Productos"
import { productosApi } from "./features/productos/productosApi"
import { VentasDashboard } from "./features/ventas/VentasDashboard"
import { ventasApi } from "./features/ventas/ventasApi"

export const App = () => {
  const dispatch = useAppDispatch()
  const { inicializando, usuario } = useAppSelector(
    estado => estado.autenticacion,
  )
  const [iniciarSesion, estadoLogin] = useIniciarSesionMutation()
  const [refrescarSesion] = useRefrescarSesionMutation()
  const [obtenerPerfil] = useLazyObtenerPerfilQuery()
  const [cerrarSesionApi, estadoCierre] = useCerrarSesionMutation()
  const [error, setError] = useState<string | null>(null)
  const [seccionCooperativa, setSeccionCooperativa] = useState<
    "resumen" | "productos" | "pedidos"
  >("productos")
  const restauracionIniciada = useRef(false)

  useEffect(() => {
    if (restauracionIniciada.current) {
      return
    }

    restauracionIniciada.current = true

    const restaurarSesion = async () => {
      try {
        const sesion = await refrescarSesion().unwrap()
        const perfil = await obtenerPerfil(sesion.accessToken).unwrap()

        dispatch(
          sesionIniciada({
            accessToken: sesion.accessToken,
            usuario: perfil,
          }),
        )
      } catch (errorRestauracion) {
        if (!esRespuestaNoAutenticada(errorRestauracion)) {
          setError(obtenerMensajeError(errorRestauracion))
        }
      } finally {
        dispatch(restauracionFinalizada())
      }
    }

    void restaurarSesion()
  }, [dispatch, obtenerPerfil, refrescarSesion])

  const enviarLogin = async (credenciales: CredencialesLogin) => {
    setError(null)

    try {
      const sesion = await iniciarSesion(credenciales).unwrap()
      dispatch(
        sesionIniciada({
          accessToken: sesion.accessToken,
          usuario: sesion.usuario,
        }),
      )
    } catch (errorLogin) {
      setError(obtenerMensajeError(errorLogin))
    }
  }

  const salir = async () => {
    setError(null)

    try {
      await cerrarSesionApi().unwrap()
      dispatch(autenticacionApi.util.resetApiState())
      dispatch(pedidosApi.util.resetApiState())
      dispatch(productosApi.util.resetApiState())
      dispatch(ventasApi.util.resetApiState())
      dispatch(vaciarCarrito())
      dispatch(sesionCerrada())
      setSeccionCooperativa("productos")
    } catch (errorCierre) {
      setError(obtenerMensajeError(errorCierre))
    }
  }

  return (
    <main className={`app-shell${usuario ? " app-shell-autenticado" : ""}`}>
      {!usuario && (
        <aside className="panel-presentacion">
          <div className="marca">
            <span aria-hidden="true" className="marca-simbolo">
              FA
            </span>
            <span className="marca-nombre">
              Feria <strong>Andina</strong>
            </span>
          </div>

          <div className="presentacion-contenido">
            <p className="presentacion-etiqueta">Crecemos en comunidad</p>
            <h1>El trabajo de todos, más cerca.</h1>
            <p className="presentacion-descripcion">
              Un espacio para acompañar a las cooperativas y acercar sus
              productos a más personas.
            </p>
          </div>

          <div aria-hidden="true" className="ornamento">
            <span className="ornamento-circulo" />
            <span className="ornamento-linea" />
            <span className="ornamento-punto" />
          </div>

          <p className="presentacion-pie">Hecho con las manos y el corazón.</p>
        </aside>
      )}

      <section
        aria-live="polite"
        className={`panel-contenido${usuario ? " panel-contenido-dashboard" : ""}`}
      >
        {inicializando ? (
          <output className="estado-cargando">
            <span aria-hidden="true" className="indicador-carga" />
            <p>Verificando tu sesión…</p>
          </output>
        ) : usuario ? (
          <div className="app-autenticada">
            <header className="barra-superior">
              <div className="marca marca-compacta">
                <span aria-hidden="true" className="marca-simbolo">
                  FA
                </span>
                <span className="marca-nombre">
                  Feria <strong>Andina</strong>
                </span>
              </div>

              {usuario.membresiaActiva && (
                <nav
                  aria-label="Secciones de la cooperativa"
                  className="panel-secciones"
                >
                  {usuario.membresiaActiva.rol === "admin" && (
                    <button
                      aria-current={
                        seccionCooperativa === "resumen" ? "page" : undefined
                      }
                      className="panel-seccion-enlace"
                      onClick={() => setSeccionCooperativa("resumen")}
                      type="button"
                    >
                      Resumen
                    </button>
                  )}
                  <button
                    aria-current={
                      seccionCooperativa === "productos" ? "page" : undefined
                    }
                    className="panel-seccion-enlace"
                    onClick={() => setSeccionCooperativa("productos")}
                    type="button"
                  >
                    Productos
                  </button>
                  <button
                    aria-current={
                      seccionCooperativa === "pedidos" ? "page" : undefined
                    }
                    className="panel-seccion-enlace"
                    onClick={() => setSeccionCooperativa("pedidos")}
                    type="button"
                  >
                    Pedidos
                  </button>
                </nav>
              )}

              <div className="usuario-barra">
                <div className="usuario-barra-datos">
                  <div className="usuario-barra-linea">
                    <h2 className="usuario-barra-nombre" id="sesion-title">
                      Hola, {usuario.nombre}
                    </h2>
                    {usuario.membresiaActiva && (
                      <p className="dashboard-cooperativa">
                        {usuario.membresiaActiva.cooperativaNombre}
                        <span>{usuario.membresiaActiva.rol}</span>
                      </p>
                    )}
                  </div>
                  <p className="sesion-email">{usuario.email}</p>
                </div>
                <button
                  className="boton-salir"
                  disabled={estadoCierre.isLoading}
                  onClick={() => void salir()}
                  type="button"
                >
                  {estadoCierre.isLoading ? "Cerrando sesión…" : "Cerrar sesión"}
                </button>
              </div>
            </header>

            <section aria-labelledby="sesion-title" className="panel-dashboard">
              {error && (
                <p className="mensaje-error" role="alert">
                  {error}
                </p>
              )}
              {usuario.membresiaActiva ? (
                seccionCooperativa === "resumen" &&
                usuario.membresiaActiva.rol === "admin" ? (
                  <VentasDashboard />
                ) : seccionCooperativa === "pedidos" ? (
                  <PedidosCooperativa />
                ) : (
                  <Productos rol={usuario.membresiaActiva.rol} />
                )
              ) : (
                <PedidosComprador />
              )}
            </section>
          </div>
        ) : (
          <Login
            error={error}
            isSubmitting={estadoLogin.isLoading}
            onSubmit={enviarLogin}
          />
        )}
      </section>
    </main>
  )
}

function esRespuestaNoAutenticada(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 401
  )
}

function obtenerMensajeError(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "No se pudo completar la solicitud. Intentá nuevamente."
  }

  if ("data" in error) {
    const datos = error.data
    if (
      typeof datos === "object" &&
      datos !== null &&
      "error" in datos &&
      typeof datos.error === "string"
    ) {
      return datos.error
    }
  }

  if ("status" in error && error.status === "FETCH_ERROR") {
    return "No pudimos conectar con el servidor. Intentá nuevamente."
  }

  if ("message" in error && typeof error.message === "string") {
    return error.message
  }

  return "No se pudo completar la solicitud. Intentá nuevamente."
}
