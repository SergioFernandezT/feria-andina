import { useMemo, useState } from "react"
import { useListarProductosQuery } from "../productos/productosApi"
import {
  useObtenerEstadisticasVentasQuery,
  type OrdenProductoVentas,
  type VentaPorMes,
} from "./ventasApi"
import "./VentasDashboard.css"

type MetricaMensual = "ingresos" | "unidades_vendidas"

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
  const [productoId, setProductoId] = useState<number | null>(null)
  const [ordenProducto, setOrdenProducto] =
    useState<OrdenProductoVentas>("ingresos")
  const [metricaMensual, setMetricaMensual] =
    useState<MetricaMensual>("ingresos")
  const errorPeriodo = validarPeriodo(desde, hasta)
  const {
    data,
    error,
    isFetching,
    isLoading,
    refetch,
  } = useObtenerEstadisticasVentasQuery(
    { desde, hasta, productoId, ordenProducto },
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
          <p className="ventas-descripcion">
            Datos de ventas confirmadas. Los pedidos no se incluyen en estas
            métricas.
          </p>
        </div>
      </header>

      <form
        className="ventas-filtros"
        onSubmit={evento => evento.preventDefault()}
      >
        <label>
          <span>Desde</span>
          <input
            max={hasta || undefined}
            onChange={evento => setDesde(evento.target.value)}
            type="date"
            value={desde}
          />
        </label>
        <label>
          <span>Hasta</span>
          <input
            min={desde || undefined}
            onChange={evento => setHasta(evento.target.value)}
            type="date"
            value={hasta}
          />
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
            <div className="ventas-sin-datos" role="status">
              <h3>Sin ventas confirmadas en este período</h3>
              <p>
                Cuando haya ventas confirmadas, vas a ver acá sus ingresos,
                productos y evolución mensual. Los pedidos se consultan por
                separado.
              </p>
            </div>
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
              <h3>Ventas confirmadas</h3>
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
            {productoSinVentas && (
              <p className="ventas-nota">
                Este producto no tuvo ventas en el período seleccionado.
              </p>
            )}
            <div className="ventas-grafico" aria-hidden="true">
              {serieMensual.map((mes, indice) => {
                const valor = valoresMensuales[indice] ?? 0
                const ancho =
                  maximoMensual > 0 && valor > 0
                    ? Math.max(1, (valor / maximoMensual) * 100)
                    : 0
                return (
                  <div className="ventas-grafico-fila" key={mes.mes}>
                    <span>{formatearMes(mes.mes)}</span>
                    <span className="ventas-grafico-pista">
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
                  </div>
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
                <p className="ventas-etiqueta">Rendimiento del catálogo</p>
                <h3 id="ventas-productos-title">Ventas por producto</h3>
              </div>
            </header>
            {data.por_producto.length === 0 ? (
              <p className="ventas-nota">
                No hay productos con ventas detalladas en este período.
              </p>
            ) : (
              <div className="ventas-tabla-contenedor">
                <table className="ventas-tabla ventas-tabla-productos">
                  <caption>Productos principales del período</caption>
                  <thead>
                    <tr>
                      <th scope="col">Producto</th>
                      <th scope="col">Unidades</th>
                      <th scope="col">Ingresos</th>
                      <th scope="col">Participación</th>
                      <th scope="col">
                        <span className="ventas-solo-lectores">
                          Tendencia mensual
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.por_producto.map(producto => (
                      <tr key={producto.producto_id}>
                        <th scope="row">{producto.nombre}</th>
                        <td>
                          {formatoNumero.format(producto.unidades_vendidas)}
                        </td>
                        <td>{formatoMoneda.format(producto.ingresos)}</td>
                        <td>
                          {formatoPorcentaje.format(producto.participacion)}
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
                    ))}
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
  const inicioMesActual = new Date()
  inicioMesActual.setDate(1)
  inicioMesActual.setHours(0, 0, 0, 0)

  const ultimoDiaMesAnterior = new Date(inicioMesActual)
  ultimoDiaMesAnterior.setDate(0)

  const inicioPeriodo = new Date(inicioMesActual)
  inicioPeriodo.setMonth(inicioPeriodo.getMonth() - 12)

  return {
    desde: formatearFechaInput(inicioPeriodo),
    hasta: formatearFechaInput(ultimoDiaMesAnterior),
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
