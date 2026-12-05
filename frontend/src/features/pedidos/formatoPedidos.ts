import type { EstadoPedido } from "./pedidosApi"

export const formatoPrecioPedido = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
})

export const formatoFechaPedido = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
})

const etiquetasEstado: Record<EstadoPedido, string> = {
  recibido: "Recibido",
  preparado: "Preparado",
  entregado: "Entregado",
  cancelado: "Cancelado",
}

export function etiquetaEstadoPedido(estado: EstadoPedido): string {
  return etiquetasEstado[estado]
}

export function obtenerMensajeErrorPedido(error: unknown): string {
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

  return "No se pudo completar la solicitud. Intentá nuevamente."
}

export function obtenerCodigoErrorPedido(error: unknown): number | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status
  }
  return null
}
