import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import { renderWithProviders } from "../../utils/test-utils"
import { VentasDashboard } from "./VentasDashboard"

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

const estadisticas = {
  periodo: { desde: "2025-01-01", hasta: "2025-12-31" },
  totales: {
    ingresos: 25350,
    cantidad_ventas: 2,
    unidades_vendidas: 4.5,
    ticket_promedio: 12675,
  },
  por_mes: [
    { mes: "2025-01", ingresos: 15600, unidades_vendidas: 3 },
    { mes: "2025-02", ingresos: 9750, unidades_vendidas: 1.5 },
  ],
  por_producto: [
    {
      producto_id: 3,
      nombre: "Miel de abeja",
      unidades_vendidas: 3.5,
      ingresos: 21450,
      participacion: 0.8462,
    },
  ],
  producto_seleccionado_por_mes: null,
}

let urlsSolicitadas: URL[]
let errorEstadisticas: boolean
let sinVentas: boolean

function crearRespuesta(status: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  })
}

function obtenerUrl(request: RequestInfo | URL): string {
  if (typeof request === "string") {
    return request
  }
  return request instanceof URL ? request.href : request.url
}

beforeEach(() => {
  urlsSolicitadas = []
  errorEstadisticas = false
  sinVentas = false
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: RequestInfo | URL) => {
      const url = new URL(obtenerUrl(request))
      urlsSolicitadas.push(url)

      if (url.pathname === "/api/productos") {
        return crearRespuesta(200, [
          {
            id: 3,
            cooperativa_id: 2,
            sku: "MN-001",
            nombre: "Miel de abeja",
            descripcion: null,
            precio: 2500,
            activo: true,
            creado_en: "2025-01-01T00:00:00.000Z",
            stock: 5,
          },
        ])
      }

      if (url.pathname === "/api/cooperativa/estadisticas/ventas") {
        return errorEstadisticas
          ? crearRespuesta(500, { error: "Error temporal de estadísticas" })
          : crearRespuesta(200, {
              ...estadisticas,
              ...(sinVentas
                ? {
                    totales: {
                      ingresos: 0,
                      cantidad_ventas: 0,
                      unidades_vendidas: 0,
                      ticket_promedio: 0,
                    },
                    por_mes: estadisticas.por_mes.map(mes => ({
                      ...mes,
                      ingresos: 0,
                      unidades_vendidas: 0,
                    })),
                    por_producto: [],
                  }
                : {}),
              producto_seleccionado_por_mes: url.searchParams.has("producto_id")
                ? estadisticas.por_mes
                : null,
            })
      }

      return crearRespuesta(404, { error: "Ruta no encontrada" })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("dashboard de ventas", () => {
  it("muestra métricas y vuelve a consultar al seleccionar un producto", async () => {
    const { user } = renderWithProviders(<VentasDashboard />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    expect(
      await screen.findByRole("heading", { name: "Resumen de ventas" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Ventas confirmadas")).toBeInTheDocument()
    expect(
      screen.getByRole("rowheader", { name: "Miel de abeja" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Ver tendencia" }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Ver tendencia" }))

    await waitFor(() => {
      expect(
        urlsSolicitadas.some(url => url.searchParams.get("producto_id") === "3"),
      ).toBe(true)
    })
    expect(
      urlsSolicitadas.every(url => !url.searchParams.has("cooperativa_id")),
    ).toBe(true)
  })

  it("expone un error de API y permite reintentar sin mostrar vacío", async () => {
    errorEstadisticas = true
    const { user } = renderWithProviders(<VentasDashboard />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    expect(
      await screen.findByRole("heading", {
        name: "No pudimos cargar las estadísticas",
      }),
    ).toBeInTheDocument()
    expect(screen.getByText("Error temporal de estadísticas")).toBeInTheDocument()
    expect(
      screen.queryByText("Sin ventas confirmadas en este período"),
    ).not.toBeInTheDocument()

    await user.click(
      screen.getByRole("button", { name: "Intentar nuevamente" }),
    )
    await waitFor(() => {
      expect(urlsSolicitadas.filter(url => url.pathname.endsWith("/ventas"))).toHaveLength(2)
    })
  })

  it("rechaza períodos de más de 60 meses antes de consultar la API", async () => {
    renderWithProviders(<VentasDashboard />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    await screen.findByRole("heading", { name: "Ventas por producto" })
    await waitFor(() => {
      expect(
        urlsSolicitadas.filter(url =>
          url.pathname.endsWith("/estadisticas/ventas"),
        ),
      ).toHaveLength(1)
    })

    const hasta = screen.getByLabelText("Hasta").getAttribute("value")
    const anioHasta = Number(hasta?.slice(0, 4))
    fireEvent.change(screen.getByLabelText("Desde"), {
      target: { value: `${anioHasta - 6}-01-01` },
    })

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "El período no puede superar los 60 meses calendario.",
    )
    expect(
      urlsSolicitadas.filter(url =>
        url.pathname.endsWith("/estadisticas/ventas"),
      ),
    ).toHaveLength(1)
  })

  it("explica cuando el período no tiene ventas confirmadas", async () => {
    sinVentas = true
    renderWithProviders(<VentasDashboard />, {
      preloadedState: {
        autenticacion: {
          accessToken: "token-admin",
          usuario,
          inicializando: false,
        },
      },
    })

    expect(
      await screen.findByRole("heading", {
        name: "Sin ventas confirmadas en este período",
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Los pedidos se consultan por separado/),
    ).toBeInTheDocument()
  })
})
