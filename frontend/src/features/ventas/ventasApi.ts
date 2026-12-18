import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { RootState } from "../../app/store"

export type OrdenProductoVentas = "ingresos" | "unidades"
export type FuenteEstadisticas = "ventas" | "pedidos" | "ambas"

export type VentaPorMes = {
  mes: string
  ingresos: number
  unidades_vendidas: number
}

export type VentaPorProducto = {
  producto_id: number
  nombre: string
  unidades_vendidas: number
  ingresos: number
  precio_promedio: number
  participacion: number
  participacion_unidades: number
}

export type ProductoMesEstadistica = {
  producto_id: number
  nombre: string
  unidades_vendidas: number
  ingresos: number
  precio_promedio: number
  participacion_ingresos: number
  participacion_unidades: number
}

export type ResumenMesProductos = {
  mes: string
  ingresos: number
  unidades_vendidas: number
  productos: ProductoMesEstadistica[]
}

export type EstadisticasVentas = {
  fuente: FuenteEstadisticas
  periodo: {
    desde: string
    hasta: string
  }
  totales: {
    ingresos: number
    cantidad_ventas: number
    unidades_vendidas: number
    ticket_promedio: number
  }
  por_mes: VentaPorMes[]
  por_producto: VentaPorProducto[]
  productos_por_mes: ResumenMesProductos[]
  producto_seleccionado_por_mes: VentaPorMes[] | null
}

export type ParametrosEstadisticasVentas = {
  desde: string
  hasta: string
  fuente: FuenteEstadisticas
  productoId: number | null
  ordenProducto: OrdenProductoVentas
}

export const ventasApi = createApi({
  reducerPath: "ventasApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api/cooperativa/estadisticas/ventas",
    prepareHeaders: (headers, { getState }) => {
      const accessToken = (getState() as RootState).autenticacion.accessToken
      if (accessToken) {
        headers.set("authorization", `Bearer ${accessToken}`)
      }
      return headers
    },
  }),
  endpoints: build => ({
    obtenerEstadisticasVentas: build.query<
      EstadisticasVentas,
      ParametrosEstadisticasVentas
    >({
      query: ({ desde, hasta, fuente, productoId, ordenProducto }) => {
        const parametros = new URLSearchParams({
          desde,
          hasta,
          fuente,
          orden_producto: ordenProducto,
        })
        if (productoId !== null) {
          parametros.set("producto_id", String(productoId))
        }
        return `?${parametros.toString()}`
      },
    }),
  }),
})

export const { useObtenerEstadisticasVentasQuery } = ventasApi
