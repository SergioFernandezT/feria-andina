import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import { renderWithProviders } from "../../utils/test-utils"
import { Productos } from "./Productos"
import type { Producto, ProductoNuevo } from "./productosApi"

const usuario = {
  id: 1,
  nombre: "Admin Demo",
  email: "admin@feria-andina.test",
  membresiaActiva: {
    cooperativaId: 2,
    cooperativaNombre: "Cooperativa Miel del Norte",
    rol: "admin" as const,
  },
}

const productoInicial: Producto = {
  id: 3,
  cooperativa_id: 2,
  sku: "MN-001",
  nombre: "Miel de abeja",
  descripcion: "Miel regional de producción artesanal.",
  precio: 2500,
  activo: true,
  creado_en: "2026-01-01T00:00:00.000Z",
  stock: 0,
}

let productos: Producto[]
let urlsSolicitadas: string[]

function crearRespuesta(status: number, cuerpo: unknown): Response {
  return new Response(status === 204 ? null : JSON.stringify(cuerpo), {
    status,
    headers:
      status === 204 ? undefined : { "content-type": "application/json" },
  })
}

function obtenerUrl(request: RequestInfo | URL): string {
  if (typeof request === "string") {
    return request
  }
  return request instanceof URL ? request.href : request.url
}

beforeEach(() => {
  productos = [{ ...productoInicial }]
  urlsSolicitadas = []

  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: RequestInfo | URL) => {
      const url = new URL(obtenerUrl(request))
      const metodo = request instanceof Request ? request.method : "GET"
      urlsSolicitadas.push(`${metodo} ${url.href}`)

      if (url.pathname !== "/api/productos") {
        const productoId = Number(url.pathname.split("/").pop())
        const producto = productos.find(item => item.id === productoId)
        if (!producto) {
          return crearRespuesta(404, { error: "Producto no encontrado" })
        }

        if (metodo === "PATCH" && request instanceof Request) {
          const cambios = (await request.json()) as Partial<Producto>
          const actualizado = { ...producto, ...cambios }
          productos = productos.map(item =>
            item.id === productoId ? actualizado : item,
          )
          return crearRespuesta(200, actualizado)
        }

        if (metodo === "DELETE") {
          productos = productos.map(item =>
            item.id === productoId ? { ...item, activo: false } : item,
          )
          return crearRespuesta(204, null)
        }

        return crearRespuesta(405, { error: "Método no permitido" })
      }

      if (metodo === "POST" && request instanceof Request) {
        const datos = (await request.json()) as ProductoNuevo
        const creado: Producto = {
          id: 8,
          cooperativa_id: 2,
          sku: datos.sku,
          nombre: datos.nombre,
          descripcion: datos.descripcion,
          precio: datos.precio,
          activo: true,
          creado_en: "2026-01-02T00:00:00.000Z",
          stock: 0,
        }
        productos = [...productos, creado]
        return crearRespuesta(201, creado)
      }

      return crearRespuesta(
        200,
        url.searchParams.get("incluirInactivos") === "true"
          ? productos
          : productos.filter(producto => producto.activo),
      )
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("catálogo de productos", () => {
  it("permite a un administrador crear un producto", async () => {
    const { user } = renderWithProviders(<Productos rol="admin" />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    expect(await screen.findByText("Miel de abeja")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Nuevo producto" }))
    await user.type(screen.getByLabelText("Nombre"), "Té Andino")
    await user.type(screen.getByLabelText("Precio"), "4500.50")
    await user.type(screen.getByLabelText(/SKU/), "MN-002")
    await user.click(screen.getByRole("button", { name: "Crear producto" }))

    expect(await screen.findByText("Té Andino")).toBeInTheDocument()
    expect(urlsSolicitadas.some(url => url.startsWith("POST "))).toBe(true)
  })

  it("permite editar, dar de baja y reactivar un producto", async () => {
    const { user } = renderWithProviders(<Productos rol="admin" />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Miel de abeja")
    await user.click(screen.getByRole("button", { name: "Editar" }))
    const campoNombre = screen.getByLabelText("Nombre")
    await user.clear(campoNombre)
    await user.type(campoNombre, "Miel del Valle")
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }))
    expect(await screen.findByText("Miel del Valle")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Dar de baja" }))
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "¿Dar de baja este producto?",
    )
    await user.click(screen.getByRole("button", { name: "Confirmar baja" }))
    expect(await screen.findByText("Dado de baja")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Reactivar" }))
    await waitFor(() => {
      expect(screen.getByText("Activo")).toBeInTheDocument()
    })
    expect(urlsSolicitadas.some(url => url.startsWith("DELETE "))).toBe(true)
  })

  it("muestra el catálogo al vendedor sin controles de administración", async () => {
    renderWithProviders(<Productos rol="vendedor" />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-vendedor",
          usuario: {
            ...usuario,
            membresiaActiva: { ...usuario.membresiaActiva, rol: "vendedor" },
          },
          inicializando: false,
        },
      },
    })

    expect(await screen.findByText("Miel de abeja")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Nuevo producto" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Editar" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText("Incluir dados de baja"),
    ).not.toBeInTheDocument()
    expect(urlsSolicitadas.some(url => url.includes("incluirInactivos"))).toBe(
      false,
    )
  })
})
