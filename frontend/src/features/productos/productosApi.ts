import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { RootState } from "../../app/store"

export type Producto = {
  id: number
  cooperativa_id: number
  sku: string | null
  nombre: string
  descripcion: string | null
  precio: number
  activo: boolean
  creado_en: string
  stock: number
}

export type ProductoNuevo = {
  sku: string | null
  nombre: string
  descripcion: string | null
  precio: number
}

export type CambiosProducto = Partial<ProductoNuevo> & {
  activo?: boolean
}

export const productosApi = createApi({
  reducerPath: "productosApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api/productos",
    prepareHeaders: (headers, { getState }) => {
      const accessToken = (getState() as RootState).autenticacion.accessToken
      if (accessToken) {
        headers.set("authorization", `Bearer ${accessToken}`)
      }
      return headers
    },
  }),
  tagTypes: ["Producto"],
  endpoints: build => ({
    listarProductos: build.query<Producto[], boolean>({
      query: incluirInactivos =>
        incluirInactivos ? "?incluirInactivos=true" : "",
      providesTags: productos =>
        productos
          ? [
              { type: "Producto", id: "LISTA" },
              ...productos.map(({ id }) => ({ type: "Producto" as const, id })),
            ]
          : [{ type: "Producto", id: "LISTA" }],
    }),
    crearProducto: build.mutation<Producto, ProductoNuevo>({
      query: cuerpo => ({
        url: "",
        method: "POST",
        body: cuerpo,
      }),
      invalidatesTags: [{ type: "Producto", id: "LISTA" }],
    }),
    modificarProducto: build.mutation<
      Producto,
      { productoId: number; cambios: CambiosProducto }
    >({
      query: ({ productoId, cambios }) => ({
        url: `/${productoId}`,
        method: "PATCH",
        body: cambios,
      }),
      invalidatesTags: [{ type: "Producto", id: "LISTA" }],
    }),
    darDeBajaProducto: build.mutation<void, number>({
      query: productoId => ({
        url: `/${productoId}`,
        method: "DELETE",
      }),
      invalidatesTags: [{ type: "Producto", id: "LISTA" }],
    }),
  }),
})

export const {
  useCrearProductoMutation,
  useDarDeBajaProductoMutation,
  useListarProductosQuery,
  useModificarProductoMutation,
} = productosApi
