import { useState, type ReactNode } from "react"
import {
  etiquetaEstadoPedido,
  formatoFechaPedido,
  formatoPrecioPedido,
  obtenerCodigoErrorPedido,
  obtenerMensajeErrorPedido,
} from "./formatoPedidos"
import {
  useActualizarEstadoPedidoMutation,
  useListarPedidosCooperativaQuery,
  useObtenerPedidoCooperativaQuery,
  type EstadoPedido,
  type PedidoDetalleCooperativa,
} from "./pedidosApi"
import "./Pedidos.css"

type FiltroPedidos = "todos" | EstadoPedido
const filtrosPedidos: FiltroPedidos[] = [
  "todos",
  "recibido",
  "preparado",
  "entregado",
  "cancelado",
]

const esFiltroPedidos = (valor: string): valor is FiltroPedidos =>
  filtrosPedidos.some(filtro => filtro === valor)

export const PedidosCooperativa = () => {
  const [filtro, setFiltro] = useState<FiltroPedidos>("todos")
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<number | null>(
    null,
  )
  const [errorOperacion, setErrorOperacion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const {
    data: pedidos = [],
    error: errorListado,
    isLoading: cargandoListado,
    isFetching: actualizandoListado,
    refetch: actualizarListado,
  } = useListarPedidosCooperativaQuery(filtro === "todos" ? undefined : filtro)
  const {
    data: pedidoDetalle,
    error: errorDetalle,
    isLoading: cargandoDetalle,
    refetch: actualizarDetalle,
  } = useObtenerPedidoCooperativaQuery(pedidoSeleccionado ?? 0, {
    skip: pedidoSeleccionado === null,
  })
  const [actualizarEstado, estadoActualizacion] =
    useActualizarEstadoPedidoMutation()

  const avanzarPedido = async (
    pedido: PedidoDetalleCooperativa,
    estado: "preparado" | "entregado",
  ) => {
    setErrorOperacion(null)
    setAviso(null)
    try {
      await actualizarEstado({ pedidoId: pedido.id, estado }).unwrap()
      setAviso(
        `El pedido #${pedido.id} ahora está ${etiquetaEstadoPedido(estado)}.`,
      )
    } catch (error) {
      setErrorOperacion(obtenerMensajeErrorPedido(error))
      if (obtenerCodigoErrorPedido(error) === 409) {
        void actualizarDetalle()
      }
    }
  }

  return (
    <section aria-labelledby="pedidos-cooperativa-title" className="pedidos">
      <header className="pedidos-encabezado">
        <div>
          <p className="pedidos-etiqueta">Gestión de compras</p>
          <h2 id="pedidos-cooperativa-title">Pedidos recibidos</h2>
          <p className="pedidos-resumen">
            Prepará y actualizá los pedidos de tu cooperativa.
          </p>
        </div>
      </header>

      {errorOperacion && (
        <p className="pedidos-mensaje pedidos-mensaje-error" role="alert">
          {errorOperacion}
        </p>
      )}
      {aviso && (
        <output
          aria-live="polite"
          className="pedidos-mensaje pedidos-mensaje-exito"
        >
          {aviso}
        </output>
      )}

      {pedidoSeleccionado === null ? (
        <section aria-label="Bandeja de pedidos" className="pedidos-seccion">
          <label className="pedidos-filtro">
            <span>Filtrar por estado</span>
            <select
              onChange={evento => {
                const valor = evento.target.value
                if (esFiltroPedidos(valor)) {
                  setFiltro(valor)
                }
              }}
              value={filtro}
            >
              <option value="todos">Todos los estados</option>
              <option value="recibido">Recibido</option>
              <option value="preparado">Preparado</option>
              <option value="entregado">Entregado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </label>

          {cargandoListado ? (
            <EstadoPedidos texto="Cargando pedidos…" />
          ) : errorListado ? (
            <EstadoVacio
              titulo="No pudimos cargar los pedidos"
              texto={obtenerMensajeErrorPedido(errorListado)}
              accion={
                <button
                  className="pedidos-boton pedidos-boton-secundario"
                  disabled={actualizandoListado}
                  onClick={() => void actualizarListado()}
                  type="button"
                >
                  {actualizandoListado
                    ? "Actualizando…"
                    : "Intentar nuevamente"}
                </button>
              }
            />
          ) : pedidos.length === 0 ? (
            <EstadoVacio
              titulo={
                filtro === "todos"
                  ? "Todavía no hay pedidos"
                  : `No hay pedidos en estado “${etiquetaEstadoPedido(filtro)}”`
              }
              texto="Los pedidos de compradores de tu cooperativa aparecerán acá."
            />
          ) : (
            <ul className="historial-lista">
              {pedidos.map(pedido => (
                <li className="historial-tarjeta" key={pedido.id}>
                  <div className="historial-tarjeta-principal">
                    <div>
                      <p className="historial-numero">Pedido #{pedido.id}</p>
                      <h3>{pedido.cliente_nombre}</h3>
                      <time dateTime={pedido.creado_en}>
                        {formatoFechaPedido.format(new Date(pedido.creado_en))}
                      </time>
                    </div>
                    <EstadoPedido estado={pedido.estado} />
                  </div>
                  <div className="historial-tarjeta-pie">
                    <strong>{formatoPrecioPedido.format(pedido.total)}</strong>
                    <button
                      className="pedidos-boton pedidos-boton-secundario"
                      onClick={() => {
                        setErrorOperacion(null)
                        setPedidoSeleccionado(pedido.id)
                      }}
                      type="button"
                    >
                      Ver detalle
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section aria-label="Detalle de pedido" className="pedidos-seccion">
          <button
            className="pedidos-boton pedidos-boton-texto"
            onClick={() => {
              setPedidoSeleccionado(null)
              setErrorOperacion(null)
              setAviso(null)
            }}
            type="button"
          >
            ← Volver a pedidos
          </button>
          {cargandoDetalle ? (
            <EstadoPedidos texto="Cargando el detalle…" />
          ) : errorDetalle ? (
            <EstadoVacio
              titulo="No pudimos abrir este pedido"
              texto={obtenerMensajeErrorPedido(errorDetalle)}
            />
          ) : pedidoDetalle ? (
            <article className="pedido-detalle">
              <header className="pedido-detalle-encabezado">
                <div>
                  <p className="pedidos-etiqueta">Pedido #{pedidoDetalle.id}</p>
                  <h3>{pedidoDetalle.cliente_nombre}</h3>
                  <time dateTime={pedidoDetalle.creado_en}>
                    {formatoFechaPedido.format(
                      new Date(pedidoDetalle.creado_en),
                    )}
                  </time>
                </div>
                <EstadoPedido estado={pedidoDetalle.estado} />
              </header>
              <ul className="pedido-lineas">
                {pedidoDetalle.items.map(item => (
                  <li key={item.producto_id}>
                    <div>
                      <strong>{item.nombre_producto}</strong>
                      <span>
                        {item.cantidad} ×{" "}
                        {formatoPrecioPedido.format(item.precio_unitario)}
                      </span>
                    </div>
                    <strong>{formatoPrecioPedido.format(item.subtotal)}</strong>
                  </li>
                ))}
              </ul>
              <div className="carrito-total">
                <span>Total confirmado</span>
                <strong>
                  {formatoPrecioPedido.format(pedidoDetalle.total)}
                </strong>
              </div>
              {pedidoDetalle.estado === "recibido" && (
                <button
                  className="pedidos-boton pedidos-boton-principal"
                  disabled={estadoActualizacion.isLoading}
                  onClick={() => void avanzarPedido(pedidoDetalle, "preparado")}
                  type="button"
                >
                  {estadoActualizacion.isLoading
                    ? "Actualizando…"
                    : "Marcar como preparado"}
                </button>
              )}
              {pedidoDetalle.estado === "preparado" && (
                <button
                  className="pedidos-boton pedidos-boton-principal"
                  disabled={estadoActualizacion.isLoading}
                  onClick={() => void avanzarPedido(pedidoDetalle, "entregado")}
                  type="button"
                >
                  {estadoActualizacion.isLoading
                    ? "Actualizando…"
                    : "Marcar como entregado"}
                </button>
              )}
            </article>
          ) : null}
        </section>
      )}
    </section>
  )
}

const EstadoPedido = ({ estado }: { estado: EstadoPedido }) => (
  <span className={`pedido-estado pedido-estado-${estado}`}>
    {etiquetaEstadoPedido(estado)}
  </span>
)

const EstadoPedidos = ({ texto }: { texto: string }) => (
  <output className="pedidos-cargando">
    <span aria-hidden="true" className="indicador-carga" />
    {texto}
  </output>
)

type EstadoVacioProps = {
  titulo: string
  texto: string
  accion?: ReactNode
}

const EstadoVacio = ({ titulo, texto, accion }: EstadoVacioProps) => (
  <div className="pedidos-vacio">
    <h3>{titulo}</h3>
    <p>{texto}</p>
    {accion}
  </div>
)
