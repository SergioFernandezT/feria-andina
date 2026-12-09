import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { ProductoCatalogo } from "./pedidosApi"

export type ItemCarrito = Pick<
  ProductoCatalogo,
  | "id"
  | "cooperativa_id"
  | "cooperativa_nombre"
  | "nombre"
  | "sku"
  | "precio"
  | "stock_disponible"
> & {
  cantidad: number
}

type EstadoCarrito = {
  cooperativaId: number | null
  cooperativaNombre: string | null
  items: ItemCarrito[]
}

type AltaCarrito = {
  producto: ProductoCatalogo
  cantidad: number
}

const estadoInicial: EstadoCarrito = {
  cooperativaId: null,
  cooperativaNombre: null,
  items: [],
}

export function esCantidadCarritoValida(cantidad: number): boolean {
  return (
    Number.isFinite(cantidad) &&
    cantidad > 0 &&
    Math.round(cantidad * 1000) / 1000 === cantidad
  )
}

export const carritoSlice = createSlice({
  name: "carrito",
  initialState: estadoInicial,
  reducers: {
    agregarProductoCarrito(state, action: PayloadAction<AltaCarrito>) {
      const { producto, cantidad } = action.payload
      if (
        !esCantidadCarritoValida(cantidad) ||
        cantidad > producto.stock_disponible ||
        (state.cooperativaId !== null &&
          state.cooperativaId !== producto.cooperativa_id)
      ) {
        return
      }

      const existente = state.items.find(item => item.id === producto.id)
      const cantidadTotal = (existente?.cantidad ?? 0) + cantidad
      if (cantidadTotal > producto.stock_disponible) {
        return
      }

      state.cooperativaId = producto.cooperativa_id
      state.cooperativaNombre = producto.cooperativa_nombre
      if (existente) {
        existente.cantidad = cantidadTotal
        existente.stock_disponible = producto.stock_disponible
        existente.precio = producto.precio
      } else {
        state.items.push({ ...producto, cantidad })
      }
    },
    cambiarCantidadCarrito(
      state,
      action: PayloadAction<{ productoId: number; cantidad: number }>,
    ) {
      const item = state.items.find(
        producto => producto.id === action.payload.productoId,
      )
      if (
        item &&
        esCantidadCarritoValida(action.payload.cantidad) &&
        action.payload.cantidad <= item.stock_disponible
      ) {
        item.cantidad = action.payload.cantidad
      }
    },
    quitarProductoCarrito(state, action: PayloadAction<number>) {
      state.items = state.items.filter(item => item.id !== action.payload)
      if (state.items.length === 0) {
        state.cooperativaId = null
        state.cooperativaNombre = null
      }
    },
    vaciarCarrito() {
      return estadoInicial
    },
  },
})

export const {
  agregarProductoCarrito,
  cambiarCantidadCarrito,
  quitarProductoCarrito,
  vaciarCarrito,
} = carritoSlice.actions
