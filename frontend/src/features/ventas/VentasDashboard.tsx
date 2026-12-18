import { useMemo, useState } from "react"
import { useListarProductosQuery } from "../productos/productosApi"
import {
  clasificarProductosDecision,
  construirSegmentosTorta,
  generarInsightsDecision,
  normalizarProductosParaAnalisis,
} from "./decisionesVentas"
import { GraficoTortaSvg } from "./GraficoTortaSvg"
import {
  useObtenerEstadisticasVentasQuery,
  type FuenteEstadisticas,
  type OrdenProductoVentas,
  type VentaPorMes,
} from "./ventasApi"
import "./VentasDashboard.css"

type MetricaMensual = "ingresos" | "unidades_vendidas"

const OPCIONES_FUENTE: ReadonlyArray<{
  valor: FuenteEstadisticas
  etiqueta: string
  descripcion: string
}> = [
  {
    valor: "ventas",
    etiqueta: "Ventas directas",
    descripcion:
      "Datos de ventas confirmadas. Cambiá de fuente para analizar pedidos o el consolidado.",
  },
  {
    valor: "pedidos",
    etiqueta: "Pedidos tienda",
    descripcion:
      "Pedidos web vigentes (recibidos, preparados y entregados). Excluye pedidos cancelados.",
  },
  {
    valor: "ambas",
    etiqueta: "Consolidado",
    descripcion:
      "Vista combinada de ventas directas confirmadas y pedidos web vigentes.",
  },
]

const formatoMoneda = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
})
const formatoNumero = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 3,
})
const formatoPorcentaje = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
})
const formatoMes = new Intl.DateTimeFormat("es-AR", {
  month: "short",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
})

export const VentasDashboard = () => {
  const [periodoInicial] = useState(obtenerPeriodoInicial)
  const [desde, setDesde] = useState(periodoInicial.desde)
  const [hasta, setHasta] = useState(periodoInicial.hasta)
  const [fuente, setFuente] = useState<FuenteEstadisticas>("ventas")
  const [productoId, setProductoId] = useState<number | null>(null)
  const [ordenProducto, setOrdenProducto] =
    useState<OrdenProductoVentas>("ingresos")
  const [metricaMensual, setMetricaMensual] =
    useState<MetricaMensual>("ingresos")
  const [mesFocal, setMesFocal] = useState<string>("")
  const [productoResaltadoId, setProductoResaltadoId] = useState<number | null>(
    null,
  )

  const errorPeriodo = validarPeriodo(desde, hasta)
  const { data, error, isFetching, isLoading, refetch } =
    useObtenerEstadisticasVentasQuery(
      { desde, hasta, fuente, productoId, ordenProducto },
      { skip: errorPeriodo !== null },
    )
  const {
    data: productos = [],
    error: errorProductos,
    isLoading: cargandoProductos,
  } = useListarProductosQuery(true)

  const productosOrdenados = useMemo(
    () => [...productos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [productos],
  )

  const serieMensual: VentaPorMes[] =
    productoId !== null
      ? (data?.producto_seleccionado_por_mes ?? [])
      : (data?.por_mes ?? [])
  const valoresMensuales = serieMensual.map(mes =>
    metricaMensual === "ingresos" ? mes.ingresos : mes.unidades_vendidas,
  )
  const maximoMensual = Math.max(...valoresMensuales, 0)
  const tituloGrafico =
    metricaMensual === "ingresos" ? "Ingresos por mes" : "Unidades por mes"
  const productoSinVentas =
    productoId !== null &&
    serieMensual.every(
      mes => mes.ingresos === 0 && mes.unidades_vendidas === 0,
    )

  const mesFocalValido = useMemo(() => {
    if (!mesFocal || !data?.por_mes.some(item => item.mes === mesFocal)) {
      return null
    }
    return mesFocal
  }, [data, mesFocal])

  const resumenMesFocal = useMemo(() => {
    if (!mesFocalValido || !data?.productos_por_mes) {
      return null
    }
    return (
      data.productos_por_mes.find(item => item.mes === mesFocalValido) ?? null
    )
  }, [data, mesFocalValido])

  const productosAnalisis = useMemo(() => {
    if (!data) {
      return []
    }
    const base = normalizarProductosParaAnalisis(
      data.por_producto,
      resumenMesFocal ? resumenMesFocal.productos : null,
    )
    const clasificados = clasificarProductosDecision(base)
    return [...clasificados].sort((a, b) =>
      ordenProducto === "unidades"
        ? b.unidades_vendidas - a.unidades_vendidas ||
          b.ingresos - a.ingresos ||
          a.producto_id - b.producto_id
        : b.ingresos - a.ingresos ||
          b.unidades_vendidas - a.unidades_vendidas ||
          a.producto_id - b.producto_id,
    )
  }, [data, ordenProducto, resumenMesFocal])

  const segmentosIngresos = useMemo(
    () => construirSegmentosTorta(productosAnalisis, "ingresos"),
    [productosAnalisis],
  )
  const segmentosUnidades = useMemo(
    () => construirSegmentosTorta(productosAnalisis, "unidades_vendidas"),
    [productosAnalisis],
  )

  const totalIngresosFoco = resumenMesFocal
    ? resumenMesFocal.ingresos
    : (data?.totales.ingresos ?? 0)
  const totalUnidadesFoco = resumenMesFocal
    ? resumenMesFocal.unidades_vendidas
    : (data?.totales.unidades_vendidas ?? 0)

  const insights = useMemo(() => {
    if (!data) {
      return []
    }
    return generarInsightsDecision({
      productos: productosAnalisis,
      catalogoProductos: productos,
      porMes: data.por_mes,
      mesFocal: mesFocalValido,
      etiquetaMes: formatearMes,
    })
  }, [data, mesFocalValido, productos, productosAnalisis])

  const infoFuente =
    OPCIONES_FUENTE.find(item => item.valor === fuente) ?? OPCIONES_FUENTE[0]

  const etiquetaOperaciones =
    fuente === "ventas"
      ? "Ventas confirmadas"
      : fuente === "pedidos"
        ? "Pedidos confirmados"
        : "Operaciones totales"

  const aplicarAtajoPeriodo = (meses: number) => {
    const rango = obtenerRangoUltimosMeses(meses)
    setDesde(rango.desde)
    setHasta(rango.hasta)
    setMesFocal("")
  }

  const cambiarProducto = (valor: string) => {
    if (!valor) {
      setProductoId(null)
      return
    }

    const id = Number(valor)
    if (Number.isSafeInteger(id) && id > 0) {
      setProductoId(id)
    }
  }

  return (
    <section aria-labelledby="ventas-title" className="ventas-dashboard">
      <header className="ventas-encabezado">
        <div>
          <p className="ventas-etiqueta">Análisis de la cooperativa</p>
          <h2 id="ventas-title">Resumen de ventas</h2>
          <p className="ventas-descripcion">{infoFuente.descripcion}</p>
        </div>

        <fieldset className="ventas-conmutador">
          <legend className="ventas-solo-lectores">Fuente de datos</legend>
          {OPCIONES_FUENTE.map(opcion => (
            <button
              aria-pressed={fuente === opcion.valor}
              className="ventas-conmutador-boton"
              key={opcion.valor}
              onClick={() => setFuente(opcion.valor)}
              type="button"
            >
              {opcion.etiqueta}
            </button>
          ))}
        </fieldset>
      </header>

      <form
        className="ventas-filtros"
        onSubmit={evento => evento.preventDefault()}
      >
        <fieldset className="ventas-atajos">
          <legend className="ventas-solo-lectores">Atajos de fecha</legend>
          <button
            className="ventas-atajo-boton"
            onClick={() => aplicarAtajoPeriodo(1)}
            type="button"
          >
            Este mes
          </button>
          <button
            className="ventas-atajo-boton"
            onClick={() => aplicarAtajoPeriodo(3)}
            type="button"
          >
            Últimos 3 meses
          </button>
          <button
            className="ventas-atajo-boton"
            onClick={() => aplicarAtajoPeriodo(12)}
            type="button"
          >
            Últimos 12 meses
          </button>
        </fieldset>

        <label>
          <span>Desde</span>
          <input
            max={hasta || undefined}
            onChange={evento => {
              setDesde(evento.target.value)
              setMesFocal("")
            }}
            type="date"
            value={desde}
          />
        </label>
        <label>
          <span>Hasta</span>
          <input
            min={desde || undefined}
            onChange={evento => {
              setHasta(evento.target.value)
              setMesFocal("")
            }}
            type="date"
            value={hasta}
          />
        </label>
        <label>
          <span>Mes foco (tortas y decisiones)</span>
          <select
            disabled={!data || data.por_mes.length === 0}
            onChange={evento => setMesFocal(evento.target.value)}
            value={mesFocalValido ?? ""}
          >
            <option value="">Todo el período</option>
            {(data?.por_mes ?? []).map(mes => (
              <option key={mes.mes} value={mes.mes}>
                {formatearMes(mes.mes)}
              </option>
            ))}
          </select>
        </label>
        <label className="ventas-filtro-producto">
          <span>Producto para ver su tendencia</span>
          <select
            disabled={cargandoProductos || Boolean(errorProductos)}
            onChange={evento => cambiarProducto(evento.target.value)}
            value={productoId ?? ""}
          >
            <option value="">Todos los productos</option>
            {productosOrdenados.map(producto => (
              <option key={producto.id} value={producto.id}>
                {producto.nombre}
                {!producto.activo ? " (dado de baja)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Ordenar productos por</span>
          <select
            onChange={evento => {
              const valor = evento.target.value
              if (esOrdenProductoVentas(valor)) {
                setOrdenProducto(valor)
              }
            }}
            value={ordenProducto}
          >
            <option value="ingresos">Ingresos</option>
            <option value="unidades">Unidades vendidas</option>
          </select>
        </label>
      </form>

      {errorPeriodo && (
        <p className="ventas-mensaje ventas-mensaje-error" role="alert">
          {errorPeriodo}
        </p>
      )}
      {errorProductos && (
        <p className="ventas-mensaje ventas-mensaje-error" role="alert">
          No pudimos cargar los productos para el filtro. El resto del resumen
          sigue disponible.
        </p>
      )}

      {isLoading ? (
        <output className="ventas-cargando">
          <span aria-hidden="true" className="indicador-carga" />
          <span>Cargando estadísticas…</span>
        </output>
      ) : errorPeriodo ? null : error ? (
        <div className="ventas-estado">
          <h3>No pudimos cargar las estadísticas</h3>
          <p>{obtenerMensajeError(error)}</p>
          <button
            className="ventas-boton"
            disabled={isFetching}
            onClick={() => void refetch()}
            type="button"
          >
            {isFetching ? "Actualizando…" : "Intentar nuevamente"}
          </button>
        </div>
      ) : data ? (
        <>
          {isFetching && (
            <output className="ventas-actualizando" aria-live="polite">
              Actualizando estadísticas…
            </output>
          )}

          {data.totales.cantidad_ventas === 0 && (
            <output className="ventas-sin-datos">
              <h3>
                {fuente === "ventas"
                  ? "Sin ventas confirmadas en este período"
                  : fuente === "pedidos"
                    ? "Sin pedidos confirmados en este período"
                    : "Sin movimientos confirmados en este período"}
              </h3>
              <p>
                {fuente === "ventas"
                  ? "Cuando haya ventas confirmadas, vas a ver acá sus ingresos, productos y evolución mensual. Los pedidos se consultan por separado o desde el conmutador superior."
                  : "Probá ampliando el rango de fechas o alternando entre Ventas directas, Pedidos tienda y Consolidado."}
              </p>
            </output>
          )}

          <section
            aria-label="Indicadores de ventas"
            className="ventas-indicadores"
          >
            <article className="ventas-indicador">
              <h3>Ingresos netos</h3>
              <p>{formatoMoneda.format(data.totales.ingresos)}</p>
            </article>
            <article className="ventas-indicador">
              <h3>{etiquetaOperaciones}</h3>
              <p>{formatoNumero.format(data.totales.cantidad_ventas)}</p>
            </article>
            <article className="ventas-indicador">
              <h3>Unidades vendidas</h3>
              <p>{formatoNumero.format(data.totales.unidades_vendidas)}</p>
            </article>
            <article className="ventas-indicador">
              <h3>Ticket promedio</h3>
              <p>{formatoMoneda.format(data.totales.ticket_promedio)}</p>
            </article>
          </section>

          {insights.length > 0 && (
            <section
              aria-labelledby="ventas-decisiones-title"
              className="ventas-panel"
            >
              <header className="ventas-panel-encabezado">
                <div>
                  <p className="ventas-etiqueta">Soporte a decisiones</p>
                  <h3 id="ventas-decisiones-title">
                    Lectura rápida{" "}
                    {mesFocalValido
                      ? `(${formatearMes(mesFocalValido)})`
                      : "del período"}
                  </h3>
                </div>
                {mesFocalValido && (
                  <button
                    className="ventas-boton-seleccionar"
                    onClick={() => setMesFocal("")}
                    type="button"
                  >
                    Ver todo el período
                  </button>
                )}
              </header>
              <ul className="ventas-insights">
                {insights.map(insight => (
                  <li
                    className={`ventas-insight ventas-insight-${insight.tipo}`}
                    key={insight.id}
                  >
                    <strong>{insight.titulo}</strong>
                    <span>{insight.detalle}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            aria-labelledby="ventas-tortas-title"
            className="ventas-panel"
          >
            <header className="ventas-panel-encabezado">
              <div>
                <p className="ventas-etiqueta">
                  Distribución por precio y cantidad
                </p>
                <h3 id="ventas-tortas-title">
                  Composición de productos{" "}
                  {mesFocalValido
                    ? `en ${formatearMes(mesFocalValido)}`
                    : "del período"}
                </h3>
              </div>
            </header>

            <div className="ventas-tortas-grid">
              <GraficoTortaSvg
                formatearValor={valor => formatoMoneda.format(valor)}
                onResaltarProducto={setProductoResaltadoId}
                onSeleccionarProducto={id =>
                  setProductoId(actual => (actual === id ? null : id))
                }
                productoResaltadoId={productoResaltadoId}
                segmentos={segmentosIngresos}
                subtitulo="Cuánto aporta cada producto a la facturación ($)."
                titulo="Participación por ingresos ($)"
                totalEtiqueta="Ingresos"
                totalTexto={formatoMoneda.format(totalIngresosFoco)}
              />
              <GraficoTortaSvg
                formatearValor={valor => `${formatoNumero.format(valor)} u.`}
                onResaltarProducto={setProductoResaltadoId}
                onSeleccionarProducto={id =>
                  setProductoId(actual => (actual === id ? null : id))
                }
                productoResaltadoId={productoResaltadoId}
                segmentos={segmentosUnidades}
                subtitulo="Qué porcentaje del volumen físico mueve cada artículo."
                titulo="Participación por cantidad (u.)"
                totalEtiqueta="Unidades"
                totalTexto={`${formatoNumero.format(totalUnidadesFoco)} u.`}
              />
            </div>
          </section>

          <section
            aria-labelledby="ventas-mensuales-title"
            className="ventas-panel"
          >
            <header className="ventas-panel-encabezado">
              <div>
                <p className="ventas-etiqueta">Evolución</p>
                <h3 id="ventas-mensuales-title">{tituloGrafico}</h3>
              </div>
              <label className="ventas-selector-metrica">
                <span>Mostrar</span>
                <select
                  onChange={evento => {
                    const valor = evento.target.value
                    if (esMetricaMensual(valor)) {
                      setMetricaMensual(valor)
                    }
                  }}
                  value={metricaMensual}
                >
                  <option value="ingresos">Ingresos</option>
                  <option value="unidades_vendidas">Unidades</option>
                </select>
              </label>
            </header>
            <p className="ventas-nota">
              Seleccioná un mes para enfocar las tortas y la matriz de decisión
              en sus productos vendidos.
            </p>
            {productoSinVentas && (
              <p className="ventas-nota">
                Este producto no tuvo ventas en el período seleccionado.
              </p>
            )}
            <div className="ventas-grafico">
              {serieMensual.map((mes, indice) => {
                const valor = valoresMensuales[indice] ?? 0
                const ancho =
                  maximoMensual > 0 && valor > 0
                    ? Math.max(1, (valor / maximoMensual) * 100)
                    : 0
                const esMesFocal = mesFocalValido === mes.mes
                return (
                  <button
                    aria-pressed={esMesFocal}
                    className={`ventas-grafico-fila ventas-grafico-fila-boton${esMesFocal ? " ventas-grafico-fila-activa" : ""}`}
                    key={mes.mes}
                    onClick={() =>
                      setMesFocal(actual => (actual === mes.mes ? "" : mes.mes))
                    }
                    type="button"
                  >
                    <span>{formatearMes(mes.mes)}</span>
                    <span aria-hidden="true" className="ventas-grafico-pista">
                      <span
                        className="ventas-grafico-barra"
                        style={{ width: `${ancho}%` }}
                      />
                    </span>
                    <strong>
                      {metricaMensual === "ingresos"
                        ? formatoMoneda.format(valor)
                        : formatoNumero.format(valor)}
                    </strong>
                  </button>
                )
              })}
            </div>
            <div className="ventas-tabla-contenedor">
              <table className="ventas-tabla">
                <caption>{tituloGrafico} en el período</caption>
                <thead>
                  <tr>
                    <th scope="col">Mes</th>
                    <th scope="col">Ingresos</th>
                    <th scope="col">Unidades vendidas</th>
                  </tr>
                </thead>
                <tbody>
                  {serieMensual.map(mes => (
                    <tr key={mes.mes}>
                      <th scope="row">{formatearMes(mes.mes)}</th>
                      <td>{formatoMoneda.format(mes.ingresos)}</td>
                      <td>{formatoNumero.format(mes.unidades_vendidas)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section
            aria-labelledby="ventas-productos-title"
            className="ventas-panel"
          >
            <header className="ventas-panel-encabezado">
              <div>
                <p className="ventas-etiqueta">
                  Rendimiento del catálogo{" "}
                  {mesFocalValido ? `· ${formatearMes(mesFocalValido)}` : ""}
                </p>
                <h3 id="ventas-productos-title">Ventas por producto</h3>
              </div>
            </header>
            {productosAnalisis.length === 0 ? (
              <p className="ventas-nota">
                No hay productos con ventas detalladas en esta selección.
              </p>
            ) : (
              <div className="ventas-tabla-contenedor">
                <table className="ventas-tabla ventas-tabla-productos">
                  <caption>
                    Matriz precio promedio vs cantidad{" "}
                    {mesFocalValido
                      ? `en ${formatearMes(mesFocalValido)}`
                      : "del período"}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Producto</th>
                      <th scope="col">Cantidad</th>
                      <th scope="col">% Cant.</th>
                      <th scope="col">Precio prom.</th>
                      <th scope="col">Ingresos</th>
                      <th scope="col">% Ingr.</th>
                      <th scope="col">Decisión sugerida</th>
                      <th scope="col">
                        <span className="ventas-solo-lectores">
                          Tendencia mensual
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {productosAnalisis.map(producto => {
                      const resaltado =
                        productoResaltadoId === producto.producto_id
                      return (
                        <tr
                          className={
                            resaltado ? "ventas-fila-resaltada" : undefined
                          }
                          key={producto.producto_id}
                          onMouseEnter={() =>
                            setProductoResaltadoId(producto.producto_id)
                          }
                          onMouseLeave={() => setProductoResaltadoId(null)}
                        >
                          <th scope="row">{producto.nombre}</th>
                          <td>
                            {formatoNumero.format(producto.unidades_vendidas)}
                          </td>
                          <td>
                            {formatoPorcentaje.format(
                              producto.participacion_unidades,
                            )}
                          </td>
                          <td>{formatoMoneda.format(producto.precio_promedio)}</td>
                          <td>{formatoMoneda.format(producto.ingresos)}</td>
                          <td>
                            {formatoPorcentaje.format(
                              producto.participacion_ingresos,
                            )}
                          </td>
                          <td className="ventas-celda-decision">
                            <span
                              className={`ventas-badge ventas-badge-${producto.categoria}`}
                            >
                              {producto.etiqueta}
                            </span>
                            <span className="ventas-recomendacion">
                              {producto.recomendacion}
                            </span>
                          </td>
                          <td>
                            <button
                              aria-pressed={productoId === producto.producto_id}
                              className="ventas-boton-seleccionar"
                              onClick={() =>
                                setProductoId(
                                  productoId === producto.producto_id
                                    ? null
                                    : producto.producto_id,
                                )
                              }
                              type="button"
                            >
                              {productoId === producto.producto_id
                                ? "Mostrar todos"
                                : "Ver tendencia"}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  )
}

function obtenerPeriodoInicial(): { desde: string; hasta: string } {
  return obtenerRangoUltimosMeses(12)
}

function obtenerRangoUltimosMeses(meses: number): {
  desde: string
  hasta: string
} {
  const hoy = new Date()
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - (meses - 1), 1)
  return {
    desde: formatearFechaInput(inicio),
    hasta: formatearFechaInput(hoy),
  }
}

function formatearFechaInput(fecha: Date): string {
  const anio = fecha.getFullYear()
  const mes = String(fecha.getMonth() + 1).padStart(2, "0")
  const dia = String(fecha.getDate()).padStart(2, "0")
  return `${anio}-${mes}-${dia}`
}

function validarPeriodo(desde: string, hasta: string): string | null {
  if (!desde || !hasta) {
    return "Seleccioná las fechas de inicio y fin del período."
  }
  if (!esFechaValida(desde) || !esFechaValida(hasta)) {
    return "Ingresá fechas válidas para consultar las ventas."
  }
  if (desde > hasta) {
    return "La fecha inicial no puede ser posterior a la fecha final."
  }

  const [anioInicial, mesInicial] = desde.split("-").map(Number)
  const [anioFinal, mesFinal] = hasta.split("-").map(Number)
  const cantidadMeses = (anioFinal - anioInicial) * 12 + mesFinal - mesInicial + 1
  if (cantidadMeses > 60) {
    return "El período no puede superar los 60 meses calendario."
  }

  return null
}

function esFechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number(valor.slice(0, 4)) < 1) {
    return false
  }
  const fecha = new Date(`${valor}T00:00:00.000Z`)
  return (
    Number.isFinite(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  )
}

function formatearMes(mes: string): string {
  return formatoMes.format(new Date(`${mes}-01T12:00:00.000Z`))
}

function esOrdenProductoVentas(valor: string): valor is OrdenProductoVentas {
  return valor === "ingresos" || valor === "unidades"
}

function esMetricaMensual(valor: string): valor is MetricaMensual {
  return valor === "ingresos" || valor === "unidades_vendidas"
}

function obtenerMensajeError(error: unknown): string {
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

