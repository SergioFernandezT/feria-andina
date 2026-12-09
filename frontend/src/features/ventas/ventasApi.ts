import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { RootState } from "../../app/store"

export type OrdenProductoVentas = "ingresos" | "unidades"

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
  participacion: number
}

export type EstadisticasVentas = {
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
  producto_seleccionado_por_mes: VentaPorMes[] | null
}

export type ParametrosEstadisticasVentas = {
  desde: string
  hasta: string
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
      query: ({ desde, hasta, productoId, ordenProducto }) => {
        const parametros = new URLSearchParams({
          desde,
          hasta,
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
