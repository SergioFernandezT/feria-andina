import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { screen } from "@testing-library/react"
import { renderWithProviders } from "../../utils/test-utils"
import { PedidosComprador } from "./PedidosComprador"
import { PedidosCooperativa } from "./PedidosCooperativa"
import type {
  PedidoDetalle,
  PedidoDetalleCooperativa,
  PedidoResumenCooperativa,
  ProductoCatalogo,
} from "./pedidosApi"

const usuarioComprador = {
  id: 5,
  nombre: "Compradora Demo",
  email: "compradora@feria-andina.test",
  membresiaActiva: null,
}

const usuarioCooperativa = {
  id: 6,
  nombre: "Vendedor Demo",
  email: "vendedor@feria-andina.test",
  membresiaActiva: {
    cooperativaId: 2,
    cooperativaNombre: "Cooperativa Valle Verde",
    rol: "vendedor" as const,
  },
}

const producto: ProductoCatalogo = {
  id: 8,
  cooperativa_id: 2,
  cooperativa_nombre: "Cooperativa Valle Verde",
  sku: "VV-008",
  nombre: "Quinoa real",
  descripcion: "Quinoa de cultivo local.",
  precio: 1200,
  stock_disponible: 4,
}

const productoOtraCooperativa: ProductoCatalogo = {
  ...producto,
  id: 9,
  cooperativa_id: 3,
  cooperativa_nombre: "Cooperativa Puna Viva",
  sku: "PV-009",
  nombre: "Harina de maíz",
  precio: 800,
}

const pedido: PedidoDetalle = {
  id: 44,
  cooperativa_id: 2,
  cooperativa_nombre: "Cooperativa Valle Verde",
  estado: "recibido",
  creado_en: "2026-03-10T12:00:00.000Z",
  total: 2400,
  items: [
    {
      producto_id: producto.id,
      nombre_producto: producto.nombre,
      cantidad: 2,
      precio_unitario: producto.precio,
      subtotal: 2400,
    },
  ],
}

const resumenCooperativa: PedidoResumenCooperativa = {
  ...pedido,
  cliente_nombre: "Compradora Demo",
}

const detalleCooperativa: PedidoDetalleCooperativa = {
  ...pedido,
  cliente_nombre: "Compradora Demo",
}

let estadoCreacion: number
let cuerpoCreacion: unknown
let cuerpoActualizacion: unknown
let incluirSegundoProducto: boolean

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
  estadoCreacion = 201
  cuerpoCreacion = undefined
  cuerpoActualizacion = undefined
  incluirSegundoProducto = false

  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "")
    },
  })
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: RequestInfo | URL) => {
      const url = new URL(obtenerUrl(request))
      const metodo = request instanceof Request ? request.method : "GET"

      if (url.pathname === "/api/catalogo") {
        return crearRespuesta(
          200,
          incluirSegundoProducto
            ? [producto, productoOtraCooperativa]
            : [producto],
        )
      }

      if (url.pathname === "/api/pedidos" && metodo === "POST") {
        if (request instanceof Request) {
          cuerpoCreacion = await request.json()
        }
        return estadoCreacion === 201
          ? crearRespuesta(201, pedido)
          : crearRespuesta(estadoCreacion, {
              error: "El stock disponible cambió. Revisá el catálogo.",
            })
      }

      if (url.pathname === "/api/pedidos") {
        return crearRespuesta(200, [])
      }

      if (url.pathname === "/api/cooperativa/pedidos/44/estado") {
        if (request instanceof Request) {
          cuerpoActualizacion = await request.json()
        }
        return crearRespuesta(200, {
          ...detalleCooperativa,
          estado: "preparado",
        })
      }

      if (url.pathname === "/api/cooperativa/pedidos/44") {
        return crearRespuesta(200, detalleCooperativa)
      }

      if (url.pathname === "/api/cooperativa/pedidos") {
        return crearRespuesta(200, [resumenCooperativa])
      }

      return crearRespuesta(404, { error: "Ruta no encontrada" })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("pedidos de compradores", () => {
  it("envía únicamente productos y cantidades, y vacía el carrito al confirmar", async () => {
    const { store, user } = renderWithProviders(<PedidosComprador />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-comprador",
          usuario: usuarioComprador,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Quinoa real")
    await user.click(screen.getByRole("button", { name: "Agregar" }))
    await user.click(screen.getByRole("button", { name: /Carrito/ }))
    await user.click(screen.getByRole("button", { name: "Confirmar pedido" }))

    expect(
      await screen.findByRole("heading", { name: "¡Gracias por tu compra!" }),
    ).toBeInTheDocument()
    expect(cuerpoCreacion).toEqual({
      items: [{ producto_id: producto.id, cantidad: 1 }],
    })
    expect(store.getState().carrito.items).toEqual([])
  })

  it("conserva el carrito cuando el backend rechaza el pedido por stock", async () => {
    estadoCreacion = 409
    const { store, user } = renderWithProviders(<PedidosComprador />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-comprador",
          usuario: usuarioComprador,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Quinoa real")
    await user.click(screen.getByRole("button", { name: "Agregar" }))
    await user.click(screen.getByRole("button", { name: /Carrito/ }))
    await user.click(screen.getByRole("button", { name: "Confirmar pedido" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El stock disponible cambió. Revisá el catálogo.",
    )
    expect(store.getState().carrito.items).toHaveLength(1)
    expect(
      screen.getByRole("button", { name: "Confirmar pedido" }),
    ).toBeInTheDocument()
  })

  it("pide confirmación y reemplaza el carrito al elegir otra cooperativa", async () => {
    incluirSegundoProducto = true
    const { store, user } = renderWithProviders(<PedidosComprador />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-comprador",
          usuario: usuarioComprador,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Quinoa real")
    await user.click(screen.getAllByRole("button", { name: "Agregar" })[0])
    await user.click(screen.getAllByRole("button", { name: "Agregar" })[1])

    expect(
      await screen.findByRole("dialog", {
        name: "¿Cambiar de cooperativa?",
      }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", { name: "Vaciar y agregar producto" }),
    )

    expect(store.getState().carrito.items).toMatchObject([
      { id: productoOtraCooperativa.id, cooperativa_id: 3, cantidad: 1 },
    ])
  })

  it("filtra el catálogo por cooperativa y disponibilidad, e indica unidades en carrito", async () => {
    incluirSegundoProducto = true
    const { user } = renderWithProviders(<PedidosComprador />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-comprador",
          usuario: usuarioComprador,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Quinoa real")
    expect(screen.getByText("Harina de maíz")).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText("Cooperativa"), "3")
    expect(screen.queryByText("Quinoa real")).toBeNull()
    expect(screen.getByText("Harina de maíz")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Agregar" }))
    expect(screen.getByText("En carrito: 1")).toBeInTheDocument()
  })
})

describe("gestión de pedidos de cooperativa", () => {
  it("permite pasar un pedido recibido a preparado", async () => {
    const { user } = renderWithProviders(<PedidosCooperativa />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-vendedor",
          usuario: usuarioCooperativa,
          inicializando: false,
        },
      },
    })

    await screen.findByText("Compradora Demo")
    await user.click(screen.getByRole("button", { name: "Ver detalle" }))
    await screen.findByRole("heading", { name: "Compradora Demo" })
    await user.click(
      screen.getByRole("button", { name: "Marcar como preparado" }),
    )

    expect(
      await screen.findByText("El pedido #44 ahora está Preparado."),
    ).toBeInTheDocument()
    expect(cuerpoActualizacion).toEqual({ estado: "preparado" })
  })
})
