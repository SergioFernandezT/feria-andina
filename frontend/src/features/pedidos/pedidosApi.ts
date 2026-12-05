import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { RootState } from "../../app/store"

export type EstadoPedido = "recibido" | "preparado" | "entregado" | "cancelado"

export type ProductoCatalogo = {
  id: number
  cooperativa_id: number
  cooperativa_nombre: string
  sku: string | null
  nombre: string
  descripcion: string | null
  precio: number
  stock_disponible: number
}

export type ItemPedido = {
  producto_id: number
  nombre_producto: string
  cantidad: number
  precio_unitario: number
  subtotal: number
}

export type PedidoResumen = {
  id: number
  cooperativa_id: number
  cooperativa_nombre: string
  estado: EstadoPedido
  creado_en: string
  total: number
}

export type PedidoDetalle = PedidoResumen & {
  items: ItemPedido[]
}

export type PedidoResumenCooperativa = PedidoResumen & {
  cliente_nombre: string
}

export type PedidoDetalleCooperativa = PedidoDetalle & {
  cliente_nombre: string
}

export type NuevoPedido = {
  items: { producto_id: number; cantidad: number }[]
}

export const pedidosApi = createApi({
  reducerPath: "pedidosApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api",
    prepareHeaders: (headers, { getState }) => {
      const accessToken = (getState() as RootState).autenticacion.accessToken
      if (accessToken) {
        headers.set("authorization", `Bearer ${accessToken}`)
      }
      return headers
    },
  }),
  tagTypes: [
    "Catalogo",
    "PedidosComprador",
    "PedidoComprador",
    "PedidosCooperativa",
    "PedidoCooperativa",
  ],
  endpoints: build => ({
    listarCatalogo: build.query<ProductoCatalogo[], void>({
      query: () => "/catalogo",
      providesTags: [{ type: "Catalogo", id: "LISTA" }],
    }),
    crearPedido: build.mutation<PedidoDetalle, NuevoPedido>({
      query: cuerpo => ({
        url: "/pedidos",
        method: "POST",
        body: cuerpo,
      }),
      invalidatesTags: [
        { type: "Catalogo", id: "LISTA" },
        { type: "PedidosComprador", id: "LISTA" },
      ],
    }),
    listarPedidosComprador: build.query<PedidoResumen[], void>({
      query: () => "/pedidos",
      providesTags: pedidos =>
        pedidos
          ? [
              { type: "PedidosComprador", id: "LISTA" },
              ...pedidos.map(({ id }) => ({
                type: "PedidoComprador" as const,
                id,
              })),
            ]
          : [{ type: "PedidosComprador", id: "LISTA" }],
    }),
    obtenerPedidoComprador: build.query<PedidoDetalle, number>({
      query: pedidoId => `/pedidos/${pedidoId}`,
      providesTags: (_pedido, _error, id) => [{ type: "PedidoComprador", id }],
    }),
    cancelarPedido: build.mutation<PedidoDetalle, number>({
      query: pedidoId => ({
        url: `/pedidos/${pedidoId}/cancelacion`,
        method: "POST",
      }),
      invalidatesTags: (_pedido, _error, id) => [
        { type: "Catalogo", id: "LISTA" },
        { type: "PedidosComprador", id: "LISTA" },
        { type: "PedidoComprador", id },
      ],
    }),
    listarPedidosCooperativa: build.query<
      PedidoResumenCooperativa[],
      EstadoPedido | undefined
    >({
      query: estado =>
        estado
          ? `/cooperativa/pedidos?estado=${encodeURIComponent(estado)}`
          : "/cooperativa/pedidos",
      providesTags: pedidos =>
        pedidos
          ? [
              { type: "PedidosCooperativa", id: "LISTA" },
              ...pedidos.map(({ id }) => ({
                type: "PedidoCooperativa" as const,
                id,
              })),
            ]
          : [{ type: "PedidosCooperativa", id: "LISTA" }],
    }),
    obtenerPedidoCooperativa: build.query<PedidoDetalleCooperativa, number>({
      query: pedidoId => `/cooperativa/pedidos/${pedidoId}`,
      providesTags: (_pedido, _error, id) => [
        { type: "PedidoCooperativa", id },
      ],
    }),
    actualizarEstadoPedido: build.mutation<
      PedidoDetalleCooperativa,
      { pedidoId: number; estado: "preparado" | "entregado" }
    >({
      query: ({ pedidoId, estado }) => ({
        url: `/cooperativa/pedidos/${pedidoId}/estado`,
        method: "PATCH",
        body: { estado },
      }),
      invalidatesTags: (_pedido, _error, { pedidoId }) => [
        { type: "PedidosCooperativa", id: "LISTA" },
        { type: "PedidoCooperativa", id: pedidoId },
      ],
    }),
  }),
})

export const {
  useActualizarEstadoPedidoMutation,
  useCancelarPedidoMutation,
  useCrearPedidoMutation,
  useListarCatalogoQuery,
  useListarPedidosCompradorQuery,
  useListarPedidosCooperativaQuery,
  useObtenerPedidoCompradorQuery,
  useObtenerPedidoCooperativaQuery,
} = pedidosApi
