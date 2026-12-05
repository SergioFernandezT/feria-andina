import { screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { App } from "./App"
import { renderWithProviders } from "./utils/test-utils"

const usuario = {
  id: 4,
  nombre: "Usuario Demo",
  email: "demo@feria-andina.test",
}

const sesion = {
  accessToken: "token-de-prueba",
  tokenType: "Bearer",
  expiresIn: 900,
  usuario,
}

let refreshValido: boolean
let credencialesValidas: boolean
const RequestOriginal = globalThis.Request

function crearRespuesta(status: number, cuerpo: unknown): Response {
  return new Response(status === 204 ? null : JSON.stringify(cuerpo), {
    status,
    headers: status === 204 ? undefined : { "content-type": "application/json" },
  })
}

function obtenerUrl(request: RequestInfo | URL): string {
  if (typeof request === "string") {
    return request
  }

  if (request instanceof URL) {
    return request.href
  }

  return request.url
}

beforeEach(() => {
  refreshValido = false
  credencialesValidas = true

  vi.stubGlobal(
    "Request",
    class extends RequestOriginal {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(
          typeof input === "string"
            ? new URL(input, "http://localhost:3000")
            : input,
          init,
        )
      }
    },
  )

  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: RequestInfo | URL) => {
      const url = obtenerUrl(request)

      if (url.endsWith("/refresh")) {
        return refreshValido
          ? crearRespuesta(200, sesion)
          : crearRespuesta(401, { error: "Sesión inválida o vencida" })
      }

      if (url.endsWith("/login")) {
        return credencialesValidas
          ? crearRespuesta(200, sesion)
          : crearRespuesta(401, { error: "Credenciales inválidas" })
      }

      if (url.endsWith("/me")) {
        return crearRespuesta(200, usuario)
      }

      if (url.endsWith("/logout")) {
        return crearRespuesta(204, null)
      }

      return crearRespuesta(404, { error: "Ruta no encontrada" })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("login de Feria Andina", () => {
  it("muestra campos requeridos y permite mostrar u ocultar la contraseña", async () => {
    const { user } = renderWithProviders(<App />)

    expect(await screen.findByRole("heading", { name: "Qué bueno verte" }))
      .toBeInTheDocument()

    const email = screen.getByLabelText("Correo electrónico")
    const contrasena = screen.getByLabelText("Contraseña")

    expect(email).toBeRequired()
    expect(contrasena).toBeRequired()
    expect(contrasena).toHaveAttribute("type", "password")

    await user.click(screen.getByRole("button", { name: "Mostrar contraseña" }))
    expect(contrasena).toHaveAttribute("type", "text")
  })

  it("muestra el error de credenciales del backend", async () => {
    credencialesValidas = false
    const { user } = renderWithProviders(<App />)

    await user.type(
      await screen.findByLabelText("Correo electrónico"),
      usuario.email,
    )
    await user.type(screen.getByLabelText("Contraseña"), "incorrecta")
    await user.click(screen.getByRole("button", { name: "Ingresar" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Credenciales inválidas",
    )
  })

  it("inicia sesión y muestra el perfil", async () => {
    const { user } = renderWithProviders(<App />)

    await user.type(
      await screen.findByLabelText("Correo electrónico"),
      usuario.email,
    )
    await user.type(screen.getByLabelText("Contraseña"), "AndinaDemo-2026!")
    await user.click(screen.getByRole("button", { name: "Ingresar" }))

    expect(
      await screen.findByRole("heading", { name: "Hola, Usuario Demo" }),
    ).toBeInTheDocument()
    expect(screen.getByText(usuario.email)).toBeInTheDocument()
  })

  it("restaura una sesión con refresh y confirma el perfil", async () => {
    refreshValido = true
    renderWithProviders(<App />)

    expect(
      await screen.findByRole("heading", { name: "Hola, Usuario Demo" }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2)
    })
  })

  it("cierra sesión y vuelve al formulario", async () => {
    const { user } = renderWithProviders(<App />)

    await user.type(
      await screen.findByLabelText("Correo electrónico"),
      usuario.email,
    )
    await user.type(screen.getByLabelText("Contraseña"), "AndinaDemo-2026!")
    await user.click(screen.getByRole("button", { name: "Ingresar" }))
    await screen.findByRole("heading", { name: "Hola, Usuario Demo" })

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }))

    expect(await screen.findByRole("heading", { name: "Qué bueno verte" }, { timeout: 3000 }))
      .toBeInTheDocument()
  })
})
