import type { ReactNode } from "react"

export type SegmentoTorta = {
  id: number | "otros"
  nombre: string
  valor: number
  participacion: number
}

type Props = {
  titulo: string
  subtitulo: string
  totalEtiqueta: string
  totalTexto: string
  segmentos: SegmentoTorta[]
  formatearValor: (valor: number) => string
  productoResaltadoId: number | null
  onResaltarProducto: (productoId: number | null) => void
  onSeleccionarProducto?: (productoId: number) => void
  pieExtra?: ReactNode
}

const PALETA_SEGMENTOS = [
  "#1f5a43",
  "#c96f4c",
  "#34745b",
  "#e09f5a",
  "#52796f",
  "#94452e",
] as const

const COLOR_OTROS = "#9aa89e"

const RADIO = 78
const CENTRO = 110
const GROSOR = 34

const formatoPorcentaje = new Intl.NumberFormat("es-AR", {
  style: "percent",
  maximumFractionDigits: 1,
})

/**
 * Renderiza un gráfico de torta (donut) SVG nativo con leyenda interactiva y accesible.
 */
export const GraficoTortaSvg = ({
  titulo,
  subtitulo,
  totalEtiqueta,
  totalTexto,
  segmentos,
  formatearValor,
  productoResaltadoId,
  onResaltarProducto,
  onSeleccionarProducto,
  pieExtra,
}: Props) => {
  const segmentosPositivos = segmentos.filter(item => item.valor > 0)
  const total = segmentosPositivos.reduce((suma, item) => suma + item.valor, 0)
  const arcos = construirArcos(segmentosPositivos, total)

  return (
    <article className="ventas-torta-tarjeta">
      <header className="ventas-torta-encabezado">
        <div>
          <h4>{titulo}</h4>
          <p>{subtitulo}</p>
        </div>
      </header>

      {total <= 0 || segmentosPositivos.length === 0 ? (
        <div className="ventas-torta-vacia">
          <svg
            aria-hidden="true"
            className="ventas-torta-svg"
            viewBox="0 0 220 220"
          >
            <circle
              cx={CENTRO}
              cy={CENTRO}
              fill="none"
              r={RADIO}
              stroke="#e8ece4"
              strokeWidth={GROSOR}
            />
            <text
              className="ventas-torta-centro-etiqueta"
              textAnchor="middle"
              x={CENTRO}
              y={CENTRO - 4}
            >
              {totalEtiqueta}
            </text>
            <text
              className="ventas-torta-centro-valor"
              textAnchor="middle"
              x={CENTRO}
              y={CENTRO + 16}
            >
              {totalTexto}
            </text>
          </svg>
          <p className="ventas-nota">Sin movimientos para graficar en esta selección.</p>
        </div>
      ) : (
        <div className="ventas-torta-cuerpo">
          <figure className="ventas-torta-figura">
            <svg
              aria-label={`${titulo}: ${totalTexto}`}
              className="ventas-torta-svg"
              role="img"
              viewBox="0 0 220 220"
            >
              {arcos.length === 1 ? (
                <circle
                  className="ventas-torta-porcion"
                  cx={CENTRO}
                  cy={CENTRO}
                  fill="none"
                  onMouseEnter={() => {
                    const id = arcos[0].segmento.id
                    onResaltarProducto(typeof id === "number" ? id : null)
                  }}
                  onMouseLeave={() => onResaltarProducto(null)}
                  r={RADIO}
                  stroke={arcos[0].color}
                  strokeWidth={
                    productoResaltadoId === arcos[0].segmento.id
                      ? GROSOR + 4
                      : GROSOR
                  }
                />
              ) : (
                arcos.map(arco => {
                  const esResaltado =
                    typeof arco.segmento.id === "number" &&
                    productoResaltadoId === arco.segmento.id
                  const atenuado =
                    productoResaltadoId !== null && !esResaltado

                  return (
                    <path
                      className="ventas-torta-porcion"
                      d={arco.d}
                      fill="none"
                      key={String(arco.segmento.id)}
                      onClick={() => {
                        if (
                          typeof arco.segmento.id === "number" &&
                          onSeleccionarProducto
                        ) {
                          onSeleccionarProducto(arco.segmento.id)
                        }
                      }}
                      onMouseEnter={() => {
                        onResaltarProducto(
                          typeof arco.segmento.id === "number"
                            ? arco.segmento.id
                            : null,
                        )
                      }}
                      onMouseLeave={() => onResaltarProducto(null)}
                      opacity={atenuado ? 0.42 : 1}
                      stroke={arco.color}
                      strokeWidth={esResaltado ? GROSOR + 5 : GROSOR}
                    >
                      <title>
                        {`${arco.segmento.nombre}: ${formatearValor(arco.segmento.valor)} (${formatoPorcentaje.format(arco.proporcion)})`}
                      </title>
                    </path>
                  )
                })
              )}
              <text
                className="ventas-torta-centro-etiqueta"
                textAnchor="middle"
                x={CENTRO}
                y={CENTRO - 5}
              >
                {totalEtiqueta}
              </text>
              <text
                className="ventas-torta-centro-valor"
                textAnchor="middle"
                x={CENTRO}
                y={CENTRO + 16}
              >
                {totalTexto}
              </text>
            </svg>
          </figure>

          <ul className="ventas-torta-leyenda">
            {arcos.map(arco => {
              const idNumerico =
                typeof arco.segmento.id === "number" ? arco.segmento.id : null
              const esResaltado =
                idNumerico !== null && productoResaltadoId === idNumerico

              return (
                <li
                  className={`ventas-torta-item${esResaltado ? " ventas-torta-item-activo" : ""}`}
                  key={String(arco.segmento.id)}
                >
                  {idNumerico !== null ? (
                    <button
                      className="ventas-torta-item-boton"
                      onBlur={() => onResaltarProducto(null)}
                      onClick={() => onSeleccionarProducto?.(idNumerico)}
                      onFocus={() => onResaltarProducto(idNumerico)}
                      onMouseEnter={() => onResaltarProducto(idNumerico)}
                      onMouseLeave={() => onResaltarProducto(null)}
                      type="button"
                    >
                      <span
                        aria-hidden="true"
                        className="ventas-torta-muestra"
                        style={{ backgroundColor: arco.color }}
                      />
                      <span className="ventas-torta-nombre">
                        {arco.segmento.nombre}
                      </span>
                      <span className="ventas-torta-valor">
                        {formatearValor(arco.segmento.valor)}
                      </span>
                      <strong className="ventas-torta-porcentaje">
                        {formatoPorcentaje.format(arco.proporcion)}
                      </strong>
                    </button>
                  ) : (
                    <div className="ventas-torta-item-contenido">
                      <span
                        aria-hidden="true"
                        className="ventas-torta-muestra"
                        style={{ backgroundColor: arco.color }}
                      />
                      <span className="ventas-torta-nombre">
                        {arco.segmento.nombre}
                      </span>
                      <span className="ventas-torta-valor">
                        {formatearValor(arco.segmento.valor)}
                      </span>
                      <strong className="ventas-torta-porcentaje">
                        {formatoPorcentaje.format(arco.proporcion)}
                      </strong>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {pieExtra}
    </article>
  )
}

type Arco = {
  segmento: SegmentoTorta
  color: string
  proporcion: number
  d: string
}

function construirArcos(segmentos: SegmentoTorta[], total: number): Arco[] {
  if (total <= 0) {
    return []
  }

  let anguloAcumulado = -90
  return segmentos.map((segmento, indice) => {
    const proporcion = segmento.valor / total
    const barrido = proporcion * 360
    const inicio = anguloAcumulado
    const fin = anguloAcumulado + Math.min(barrido, 359.99)
    anguloAcumulado += barrido

    const color =
      segmento.id === "otros"
        ? COLOR_OTROS
        : PALETA_SEGMENTOS[indice % PALETA_SEGMENTOS.length]

    return {
      segmento,
      color,
      proporcion,
      d: describirArco(CENTRO, CENTRO, RADIO, inicio, fin),
    }
  })
}

function describirArco(
  cx: number,
  cy: number,
  radio: number,
  anguloInicio: number,
  anguloFin: number,
): string {
  const inicio = polarACartesiano(cx, cy, radio, anguloFin)
  const fin = polarACartesiano(cx, cy, radio, anguloInicio)
  const arcoGrande = anguloFin - anguloInicio <= 180 ? "0" : "1"
  return `M ${inicio.x} ${inicio.y} A ${radio} ${radio} 0 ${arcoGrande} 0 ${fin.x} ${fin.y}`
}

function polarACartesiano(
  cx: number,
  cy: number,
  radio: number,
  anguloEnGrados: number,
): { x: number; y: number } {
  const radianes = (anguloEnGrados * Math.PI) / 180
  return {
    x: cx + radio * Math.cos(radianes),
    y: cy + radio * Math.sin(radianes),
  }
}
