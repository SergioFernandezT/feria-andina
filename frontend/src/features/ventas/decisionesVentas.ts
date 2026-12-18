import type { Producto } from "../productos/productosApi"
import type { SegmentoTorta } from "./GraficoTortaSvg"
import type {
  ProductoMesEstadistica,
  VentaPorMes,
  VentaPorProducto,
} from "./ventasApi"

export type CategoriaDecision =
  | "estrella"
  | "alto-valor"
  | "traccionador"
  | "baja-rotacion"

export type ProductoDecision = {
  producto_id: number
  nombre: string
  unidades_vendidas: number
  ingresos: number
  precio_promedio: number
  participacion_ingresos: number
  participacion_unidades: number
  categoria: CategoriaDecision
  etiqueta: string
  recomendacion: string
}

export type InsightDecision = {
  id: string
  tipo: "concentracion" | "precio-cantidad" | "variacion" | "sin-rotacion"
  titulo: string
  detalle: string
}

const MAX_SEGMENTOS_TORTA = 6

const formatoMoneda = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
})
const formatoPorcentaje = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
})

/**
 * Normaliza productos del período completo o de un mes puntual al formato común de análisis.
 */
export function normalizarProductosParaAnalisis(
  productosPeriodo: readonly VentaPorProducto[],
  productosMes: readonly ProductoMesEstadistica[] | null,
): Omit<ProductoDecision, "categoria" | "etiqueta" | "recomendacion">[] {
  if (productosMes !== null) {
    return productosMes.map(item => ({
      producto_id: item.producto_id,
      nombre: item.nombre,
      unidades_vendidas: item.unidades_vendidas,
      ingresos: item.ingresos,
      precio_promedio:
        item.precio_promedio ??
        (item.unidades_vendidas > 0
          ? Math.round((item.ingresos / item.unidades_vendidas) * 100) / 100
          : 0),
      participacion_ingresos: item.participacion_ingresos,
      participacion_unidades: item.participacion_unidades,
    }))
  }

  const totalUnidades = productosPeriodo.reduce(
    (suma, item) => suma + item.unidades_vendidas,
    0,
  )

  return productosPeriodo.map(item => ({
    producto_id: item.producto_id,
    nombre: item.nombre,
    unidades_vendidas: item.unidades_vendidas,
    ingresos: item.ingresos,
    precio_promedio:
      item.precio_promedio ??
      (item.unidades_vendidas > 0
        ? Math.round((item.ingresos / item.unidades_vendidas) * 100) / 100
        : 0),
    participacion_ingresos: item.participacion,
    participacion_unidades:
      item.participacion_unidades ??
      (totalUnidades > 0 ? item.unidades_vendidas / totalUnidades : 0),
  }))
}

/**
 * Clasifica cada producto según su volumen vendido y precio promedio realizado para orientar decisiones.
 */
export function clasificarProductosDecision(
  productos: readonly Omit<
    ProductoDecision,
    "categoria" | "etiqueta" | "recomendacion"
  >[],
): ProductoDecision[] {
  if (productos.length === 0) {
    return []
  }

  const umbralUnidades = calcularMediana(
    productos.map(item => item.unidades_vendidas),
  )
  const umbralPrecio = calcularMediana(
    productos.map(item => item.precio_promedio),
  )

  return productos.map(item => {
    const altaCantidad =
      productos.length === 1 || item.unidades_vendidas >= umbralUnidades
    const altoPrecio =
      productos.length === 1 || item.precio_promedio >= umbralPrecio

    if (altaCantidad && altoPrecio) {
      return {
        ...item,
        categoria: "estrella",
        etiqueta: "Estrella",
        recomendacion: "Priorizar stock y asegurar reposición continua.",
      }
    }

    if (!altaCantidad && altoPrecio) {
      return {
        ...item,
        categoria: "alto-valor",
        etiqueta: "Alto valor",
        recomendacion: "Destacar en catálogo para aumentar su rotación.",
      }
    }

    if (altaCantidad && !altoPrecio) {
      return {
        ...item,
        categoria: "traccionador",
        etiqueta: "Traccionador",
        recomendacion: "Evaluar margen, combos o ajuste gradual de precio.",
      }
    }

    return {
      ...item,
      categoria: "baja-rotacion",
      etiqueta: "Baja rotación",
      recomendacion: "Revisar visibilidad, descuento o continuidad.",
    }
  })
}

/**
 * Agrupa los productos en los N principales + "Otros" para mantener legible el gráfico de torta.
 */
export function construirSegmentosTorta(
  productos: readonly ProductoDecision[],
  metrica: "ingresos" | "unidades_vendidas",
): SegmentoTorta[] {
  const ordenados = [...productos]
    .filter(item => item[metrica] > 0)
    .sort((a, b) => b[metrica] - a[metrica] || a.producto_id - b.producto_id)

  const total = ordenados.reduce((suma, item) => suma + item[metrica], 0)
  if (total <= 0) {
    return []
  }

  const principales = ordenados.slice(0, MAX_SEGMENTOS_TORTA).map(item => ({
    id: item.producto_id,
    nombre: item.nombre,
    valor: item[metrica],
    participacion: item[metrica] / total,
  }))

  if (ordenados.length <= MAX_SEGMENTOS_TORTA) {
    return principales
  }

  const valorOtros = ordenados
    .slice(MAX_SEGMENTOS_TORTA)
    .reduce((suma, item) => suma + item[metrica], 0)

  if (valorOtros <= 0) {
    return principales
  }

  return [
    ...principales,
    {
      id: "otros",
      nombre: `Otros (${ordenados.length - MAX_SEGMENTOS_TORTA})`,
      valor: valorOtros,
      participacion: valorOtros / total,
    },
  ]
}

/**
 * Genera conclusiones automáticas accionables sobre concentración, relación precio/cantidad, tendencia y catálogo sin ventas.
 */
export function generarInsightsDecision(params: {
  productos: readonly ProductoDecision[]
  catalogoProductos: readonly Producto[]
  porMes: readonly VentaPorMes[]
  mesFocal: string | null
  etiquetaMes: (mes: string) => string
}): InsightDecision[] {
  const { productos, catalogoProductos, porMes, mesFocal, etiquetaMes } = params
  const insights: InsightDecision[] = []

  if (productos.length > 0) {
    const porIngresos = [...productos].sort((a, b) => b.ingresos - a.ingresos)
    const cantidadTop = Math.min(2, porIngresos.length)
    const participacionTop = porIngresos
      .slice(0, cantidadTop)
      .reduce((suma, item) => suma + item.participacion_ingresos, 0)
    const nombresTop = porIngresos
      .slice(0, cantidadTop)
      .map(item => item.nombre)
      .join(" y ")

    insights.push({
      id: "concentracion",
      tipo: "concentracion",
      titulo: `Concentración: ${formatoPorcentaje.format(participacionTop)} de los ingresos`,
      detalle: `${nombresTop} explican la mayor parte de la facturación${mesFocal ? ` en ${etiquetaMes(mesFocal)}` : " del período"}.`,
    })

    const conMayorBrecha = [...productos].sort(
      (a, b) =>
        b.participacion_unidades -
        b.participacion_ingresos -
        (a.participacion_unidades - a.participacion_ingresos),
    )[0]

    if (
      conMayorBrecha &&
      conMayorBrecha.participacion_unidades -
        conMayorBrecha.participacion_ingresos >=
        0.1
    ) {
      insights.push({
        id: "precio-cantidad",
        tipo: "precio-cantidad",
        titulo: `Mucho volumen, menor aporte en $: ${conMayorBrecha.nombre}`,
        detalle: `Mueve ${formatoPorcentaje.format(conMayorBrecha.participacion_unidades)} de las unidades pero aporta ${formatoPorcentaje.format(conMayorBrecha.participacion_ingresos)} de los ingresos (precio prom. ${formatoMoneda.format(conMayorBrecha.precio_promedio)}).`,
      })
    } else {
      const mejorPrecio = [...productos].sort(
        (a, b) => b.precio_promedio - a.precio_promedio,
      )[0]
      if (mejorPrecio) {
        insights.push({
          id: "precio-cantidad",
          tipo: "precio-cantidad",
          titulo: `Mayor valor unitario: ${mejorPrecio.nombre}`,
          detalle: `Precio promedio de ${formatoMoneda.format(mejorPrecio.precio_promedio)} y ${formatoPorcentaje.format(mejorPrecio.participacion_ingresos)} de participación en ingresos.`,
        })
      }
    }
  }

  const variacion = calcularVariacionMensual(porMes, mesFocal)
  if (variacion) {
    const signo = variacion.porcentaje >= 0 ? "+" : ""
    insights.push({
      id: "variacion",
      tipo: "variacion",
      titulo: `Variación mensual (${etiquetaMes(variacion.mesActual)}): ${signo}${formatoPorcentaje.format(variacion.porcentaje)}`,
      detalle: `Ingresos de ${formatoMoneda.format(variacion.ingresosActual)} frente a ${formatoMoneda.format(variacion.ingresosPrevio)} en ${etiquetaMes(variacion.mesPrevio)}.`,
    })
  }

  const activosSinVentas = catalogoProductos.filter(
    producto =>
      producto.activo &&
      !productos.some(vendido => vendido.producto_id === producto.id),
  )

  if (activosSinVentas.length > 0) {
    const muestra = activosSinVentas
      .slice(0, 3)
      .map(item => item.nombre)
      .join(", ")
    const resto =
      activosSinVentas.length > 3
        ? ` y ${activosSinVentas.length - 3} más`
        : ""
    insights.push({
      id: "sin-rotacion",
      tipo: "sin-rotacion",
      titulo: `${activosSinVentas.length} ${activosSinVentas.length === 1 ? "producto activo sin ventas" : "productos activos sin ventas"}`,
      detalle: `Sin rotación${mesFocal ? ` en ${etiquetaMes(mesFocal)}` : " en el período"}: ${muestra}${resto}.`,
    })
  }

  return insights
}

function calcularMediana(valores: readonly number[]): number {
  if (valores.length === 0) {
    return 0
  }
  const ordenados = [...valores].sort((a, b) => a - b)
  const mitad = Math.floor(ordenados.length / 2)
  if (ordenados.length % 2 === 1) {
    return ordenados[mitad]
  }
  return (ordenados[mitad - 1] + ordenados[mitad]) / 2
}

function calcularVariacionMensual(
  porMes: readonly VentaPorMes[],
  mesFocal: string | null,
): {
  mesActual: string
  mesPrevio: string
  ingresosActual: number
  ingresosPrevio: number
  porcentaje: number
} | null {
  if (porMes.length < 2) {
    return null
  }

  const indice =
    mesFocal !== null
      ? porMes.findIndex(item => item.mes === mesFocal)
      : porMes.length - 1

  if (indice <= 0) {
    return null
  }

  const actual = porMes[indice]
  const previo = porMes[indice - 1]
  if (previo.ingresos <= 0) {
    return null
  }

  return {
    mesActual: actual.mes,
    mesPrevio: previo.mes,
    ingresosActual: actual.ingresos,
    ingresosPrevio: previo.ingresos,
    porcentaje: (actual.ingresos - previo.ingresos) / previo.ingresos,
  }
}
