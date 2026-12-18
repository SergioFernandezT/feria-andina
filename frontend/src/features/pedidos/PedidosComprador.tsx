import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useAppDispatch, useAppSelector } from "../../app/hooks"
import {
  agregarProductoCarrito,
  cambiarCantidadCarrito,
  esCantidadCarritoValida,
  quitarProductoCarrito,
  vaciarCarrito,
  type ItemCarrito,
} from "./carritoSlice"
import {
  etiquetaEstadoPedido,
  formatoFechaPedido,
  formatoPrecioPedido,
  obtenerCodigoErrorPedido,
  obtenerMensajeErrorPedido,
} from "./formatoPedidos"
import {
  useCancelarPedidoMutation,
  useCrearPedidoMutation,
  useListarCatalogoQuery,
  useListarPedidosCompradorQuery,
  useObtenerPedidoCompradorQuery,
  type PedidoDetalle,
  type ProductoCatalogo,
} from "./pedidosApi"
import "./Pedidos.css"

type VistaComprador =
  | "catalogo"
  | "carrito"
  | "pedidos"
  | "detalle"
  | "confirmacion"

type ProductoPendiente = {
  producto: ProductoCatalogo
  cantidad: number
}

const cantidadDe = (valor: string) => Number(valor.replace(",", "."))

export const PedidosComprador = () => {
  const dispatch = useAppDispatch()
  const carrito = useAppSelector(estado => estado.carrito)
  const [vista, setVista] = useState<VistaComprador>("catalogo")
  const [busqueda, setBusqueda] = useState("")
  const [cooperativaFiltro, setCooperativaFiltro] = useState<string>("")
  const [soloDisponibles, setSoloDisponibles] = useState(false)
  const [errorOperacion, setErrorOperacion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [productoPendiente, setProductoPendiente] =
    useState<ProductoPendiente | null>(null)
  const [pedidoSeleccionado, setPedidoSeleccionado] = useState<number | null>(
    null,
  )
  const [pedidoConfirmado, setPedidoConfirmado] =
    useState<PedidoDetalle | null>(null)
  const [pedidoParaCancelar, setPedidoParaCancelar] =
    useState<PedidoDetalle | null>(null)

  const {
    data: catalogo = [],
    error: errorCatalogo,
    isLoading: cargandoCatalogo,
    isFetching: actualizandoCatalogo,
    refetch: actualizarCatalogo,
  } = useListarCatalogoQuery()
  const {
    data: pedidos = [],
    error: errorHistorial,
    isLoading: cargandoHistorial,
    refetch: actualizarHistorial,
  } = useListarPedidosCompradorQuery(undefined, {
    skip: vista !== "pedidos",
  })
  const {
    data: pedidoDetalle,
    error: errorDetalle,
    isLoading: cargandoDetalle,
    refetch: actualizarDetalle,
  } = useObtenerPedidoCompradorQuery(pedidoSeleccionado ?? 0, {
    skip: vista !== "detalle" || pedidoSeleccionado === null,
  })
  const [crearPedido, estadoCreacion] = useCrearPedidoMutation()
  const [cancelarPedido, estadoCancelacion] = useCancelarPedidoMutation()

  const cooperativas = useMemo(() => {
    const mapa = new Map<number, string>()
    for (const item of catalogo) {
      if (!mapa.has(item.cooperativa_id)) {
        mapa.set(item.cooperativa_id, item.cooperativa_nombre)
      }
    }
    return Array.from(mapa.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
  }, [catalogo])

  const cantidadEnCarritoPorProducto = useMemo(() => {
    const mapa = new Map<number, number>()
    for (const item of carrito.items) {
      mapa.set(item.id, item.cantidad)
    }
    return mapa
  }, [carrito.items])

  const hayFiltrosActivos =
    busqueda.trim() !== "" || cooperativaFiltro !== "" || soloDisponibles

  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase("es")
    const cooperativaId =
      cooperativaFiltro === "" ? null : Number(cooperativaFiltro)

    return catalogo.filter(producto => {
      if (soloDisponibles && producto.stock_disponible <= 0) {
        return false
      }
      if (cooperativaId !== null && producto.cooperativa_id !== cooperativaId) {
        return false
      }
      if (!texto) {
        return true
      }
      return [
        producto.nombre,
        producto.sku,
        producto.descripcion,
        producto.cooperativa_nombre,
      ]
        .filter((valor): valor is string => Boolean(valor))
        .some(valor => valor.toLocaleLowerCase("es").includes(texto))
    })
  }, [busqueda, catalogo, cooperativaFiltro, soloDisponibles])

  const agregarAlCarrito = (producto: ProductoCatalogo, cantidad: number) => {
    setErrorOperacion(null)
    setAviso(null)
    const existente = carrito.items.find(item => item.id === producto.id)
    if (
      !esCantidadCarritoValida(cantidad) ||
      cantidad + (existente?.cantidad ?? 0) > producto.stock_disponible
    ) {
      setErrorOperacion(
        `La cantidad solicitada supera el stock disponible de “${producto.nombre}”.`,
      )
      return
    }

    if (
      carrito.cooperativaId !== null &&
      carrito.cooperativaId !== producto.cooperativa_id
    ) {
      setProductoPendiente({ producto, cantidad })
      return
    }

    dispatch(agregarProductoCarrito({ producto, cantidad }))
    setAviso(`“${producto.nombre}” se agregó al carrito.`)
  }

  const reemplazarCarrito = () => {
    if (!productoPendiente) {
      return
    }
    dispatch(vaciarCarrito())
    dispatch(
      agregarProductoCarrito({
        producto: productoPendiente.producto,
        cantidad: productoPendiente.cantidad,
      }),
    )
    setAviso(
      `El carrito ahora es de ${productoPendiente.producto.cooperativa_nombre}.`,
    )
    setProductoPendiente(null)
  }

  const confirmarPedido = async () => {
    setErrorOperacion(null)
    setAviso(null)
    try {
      const creado = await crearPedido({
        items: carrito.items.map(item => ({
          producto_id: item.id,
          cantidad: item.cantidad,
        })),
      }).unwrap()
      dispatch(vaciarCarrito())
      setPedidoConfirmado(creado)
      setVista("confirmacion")
    } catch (error) {
      if (obtenerCodigoErrorPedido(error) === 409) {
        void actualizarCatalogo()
      }
      setErrorOperacion(obtenerMensajeErrorPedido(error))
    }
  }

  const confirmarCancelacion = async () => {
    if (!pedidoParaCancelar) {
      return
    }

    setErrorOperacion(null)
    setAviso(null)
    try {
      await cancelarPedido(pedidoParaCancelar.id).unwrap()
      setAviso(
        `El pedido #${pedidoParaCancelar.id} se canceló y el stock fue repuesto.`,
      )
      setPedidoParaCancelar(null)
      if (vista === "detalle") {
        void actualizarDetalle()
      } else {
        void actualizarHistorial()
      }
    } catch (error) {
      setErrorOperacion(obtenerMensajeErrorPedido(error))
      if (obtenerCodigoErrorPedido(error) === 409 && vista === "detalle") {
        void actualizarDetalle()
      }
    }
  }

  const abrirDetalle = (pedidoId: number) => {
    setErrorOperacion(null)
    setPedidoSeleccionado(pedidoId)
    setVista("detalle")
  }

  return (
    <section aria-labelledby="pedidos-comprador-title" className="pedidos">
      <header className="pedidos-encabezado">
        <div className="pedidos-encabezado-titulo">
          <h2 id="pedidos-comprador-title">Catálogo de cooperativas</h2>
          <p className="pedidos-resumen">
            Un pedido por cooperativa, directo desde el productor.
          </p>
        </div>

        <nav aria-label="Secciones de compra" className="pedidos-navegacion">
          <button
            aria-current={vista === "catalogo" ? "page" : undefined}
            className="pedidos-nav-enlace"
            onClick={() => {
              setVista("catalogo")
              setErrorOperacion(null)
            }}
            type="button"
          >
            Catálogo
          </button>
          <button
            aria-current={vista === "carrito" ? "page" : undefined}
            className="pedidos-nav-enlace"
            onClick={() => {
              setVista("carrito")
              setErrorOperacion(null)
            }}
            type="button"
          >
            Carrito{" "}
            <span className="pedidos-contador">{carrito.items.length}</span>
          </button>
          <button
            aria-current={
              vista === "pedidos" || vista === "detalle" ? "page" : undefined
            }
            className="pedidos-nav-enlace"
            onClick={() => {
              setVista("pedidos")
              setErrorOperacion(null)
            }}
            type="button"
          >
            Mis pedidos
          </button>
        </nav>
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

      {vista === "catalogo" && (
        <section aria-label="Catálogo de productos" className="pedidos-seccion">
          <div className="catalogo-herramientas">
            <label className="pedidos-busqueda">
              <span>Buscar producto</span>
              <input
                onChange={evento => setBusqueda(evento.target.value)}
                placeholder="Ej.: miel, quinoa, Valle Verde"
                type="search"
                value={busqueda}
              />
            </label>

            {cooperativas.length > 1 && (
              <label className="pedidos-filtro">
                <span>Cooperativa</span>
                <select
                  onChange={evento => setCooperativaFiltro(evento.target.value)}
                  value={cooperativaFiltro}
                >
                  <option value="">Todas las cooperativas</option>
                  {cooperativas.map(coop => (
                    <option key={coop.id} value={String(coop.id)}>
                      {coop.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="catalogo-solo-disponibles">
              <input
                checked={soloDisponibles}
                onChange={evento => setSoloDisponibles(evento.target.checked)}
                type="checkbox"
              />
              <span>Solo disponibles</span>
            </label>
          </div>

          {cargandoCatalogo ? (
            <EstadoPedidos texto="Cargando el catálogo…" />
          ) : errorCatalogo ? (
            obtenerCodigoErrorPedido(errorCatalogo) === 403 ? (
              <EstadoVacio
                titulo="Tu cuenta todavía no tiene un perfil de comprador"
                texto="Cuando se habilite tu perfil de cliente, vas a poder consultar y confirmar pedidos."
                accion={
                  <button
                    className="pedidos-boton pedidos-boton-secundario"
                    disabled={actualizandoCatalogo}
                    onClick={() => void actualizarCatalogo()}
                    type="button"
                  >
                    {actualizandoCatalogo
                      ? "Consultando…"
                      : "Volver a intentar"}
                  </button>
                }
              />
            ) : (
              <EstadoVacio
                titulo="No pudimos cargar el catálogo"
                texto={obtenerMensajeErrorPedido(errorCatalogo)}
                accion={
                  <button
                    className="pedidos-boton pedidos-boton-secundario"
                    disabled={actualizandoCatalogo}
                    onClick={() => void actualizarCatalogo()}
                    type="button"
                  >
                    {actualizandoCatalogo
                      ? "Actualizando…"
                      : "Intentar nuevamente"}
                  </button>
                }
              />
            )
          ) : productosFiltrados.length === 0 ? (
            <EstadoVacio
              titulo={
                hayFiltrosActivos
                  ? "No encontramos coincidencias"
                  : "Todavía no hay productos"
              }
              texto={
                hayFiltrosActivos
                  ? "Probá ajustando la búsqueda o los filtros activos."
                  : "Los productos activos de las cooperativas aparecerán acá."
              }
              accion={
                hayFiltrosActivos ? (
                  <button
                    className="pedidos-boton pedidos-boton-secundario"
                    onClick={() => {
                      setBusqueda("")
                      setCooperativaFiltro("")
                      setSoloDisponibles(false)
                    }}
                    type="button"
                  >
                    Limpiar filtros
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="catalogo-resumen-barra">
                <p aria-live="polite" className="pedidos-conteo">
                  {productosFiltrados.length}{" "}
                  {productosFiltrados.length === 1
                    ? "producto disponible"
                    : "productos disponibles"}
                </p>
                {carrito.cooperativaNombre && (
                  <p className="catalogo-cooperativa-activa">
                    Carrito activo: <strong>{carrito.cooperativaNombre}</strong>
                  </p>
                )}
              </div>
              <ul className="catalogo-lista">
                {productosFiltrados.map(producto => (
                  <TarjetaCatalogo
                    cantidadEnCarrito={
                      cantidadEnCarritoPorProducto.get(producto.id) ?? 0
                    }
                    key={producto.id}
                    onAgregar={agregarAlCarrito}
                    producto={producto}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {vista === "carrito" && (
        <section aria-label="Carrito de compra" className="pedidos-seccion">
          {carrito.items.length === 0 ? (
            <EstadoVacio
              titulo="Tu carrito está vacío"
              texto="Explorá el catálogo y agregá productos de una cooperativa."
              accion={
                <button
                  className="pedidos-boton pedidos-boton-principal"
                  onClick={() => setVista("catalogo")}
                  type="button"
                >
                  Ir al catálogo
                </button>
              }
            />
          ) : (
            <>
              <div className="carrito-encabezado">
                <div>
                  <p className="pedidos-etiqueta">Un pedido para</p>
                  <h3>{carrito.cooperativaNombre}</h3>
                </div>
                <button
                  className="pedidos-boton pedidos-boton-texto"
                  onClick={() => dispatch(vaciarCarrito())}
                  type="button"
                >
                  Vaciar carrito
                </button>
              </div>
              <ul className="carrito-lista">
                {carrito.items.map(item => (
                  <LineaCarrito
                    key={item.id}
                    item={item}
                    onCantidad={(cantidad, error) => {
                      if (error) {
                        setErrorOperacion(error)
                        return
                      }
                      setErrorOperacion(null)
                      dispatch(
                        cambiarCantidadCarrito({
                          productoId: item.id,
                          cantidad,
                        }),
                      )
                    }}
                    onQuitar={() => dispatch(quitarProductoCarrito(item.id))}
                  />
                ))}
              </ul>
              <div className="carrito-total">
                <span>Total estimado</span>
                <strong>
                  {formatoPrecioPedido.format(
                    carrito.items.reduce(
                      (total, item) => total + item.precio * item.cantidad,
                      0,
                    ),
                  )}
                </strong>
              </div>
              <p className="pedidos-nota">
                El stock y el total definitivo se vuelven a validar al
                confirmar.
              </p>
              <button
                className="pedidos-boton pedidos-boton-principal pedidos-boton-ancho"
                disabled={
                  estadoCreacion.isLoading || carrito.items.length === 0
                }
                onClick={() => void confirmarPedido()}
                type="button"
              >
                {estadoCreacion.isLoading ? "Confirmando…" : "Confirmar pedido"}
              </button>
            </>
          )}
        </section>
      )}

      {vista === "confirmacion" && pedidoConfirmado && (
        <section
          aria-labelledby="pedido-confirmado-title"
          className="pedido-confirmado"
        >
          <span aria-hidden="true" className="pedido-confirmado-icono">
            ✓
          </span>
          <p className="pedidos-etiqueta">Pedido confirmado</p>
          <h3 id="pedido-confirmado-title">¡Gracias por tu compra!</h3>
          <p>
            El pedido <strong>#{pedidoConfirmado.id}</strong> quedó recibido por{" "}
            {pedidoConfirmado.cooperativa_nombre}.
          </p>
          <p className="pedido-confirmado-total">
            Total: {formatoPrecioPedido.format(pedidoConfirmado.total)}
          </p>
          <div className="pedidos-acciones">
            <button
              className="pedidos-boton pedidos-boton-secundario"
              onClick={() => setVista("pedidos")}
              type="button"
            >
              Ver mis pedidos
            </button>
            <button
              className="pedidos-boton pedidos-boton-principal"
              onClick={() => setVista("catalogo")}
              type="button"
            >
              Volver al catálogo
            </button>
          </div>
        </section>
      )}

      {vista === "pedidos" && (
        <section aria-label="Mis pedidos" className="pedidos-seccion">
          {cargandoHistorial ? (
            <EstadoPedidos texto="Cargando tus pedidos…" />
          ) : errorHistorial ? (
            <EstadoVacio
              titulo="No pudimos cargar tus pedidos"
              texto={obtenerMensajeErrorPedido(errorHistorial)}
              accion={
                <button
                  className="pedidos-boton pedidos-boton-secundario"
                  onClick={() => void actualizarHistorial()}
                  type="button"
                >
                  Intentar nuevamente
                </button>
              }
            />
          ) : pedidos.length === 0 ? (
            <EstadoVacio
              titulo="Todavía no tenés pedidos"
              texto="Cuando confirmes una compra, vas a encontrarla acá."
              accion={
                <button
                  className="pedidos-boton pedidos-boton-principal"
                  onClick={() => setVista("catalogo")}
                  type="button"
                >
                  Explorar catálogo
                </button>
              }
            />
          ) : (
            <ul className="historial-lista">
              {pedidos.map(pedido => (
                <li className="historial-tarjeta" key={pedido.id}>
                  <div className="historial-tarjeta-principal">
                    <div>
                      <p className="historial-numero">Pedido #{pedido.id}</p>
                      <h3>{pedido.cooperativa_nombre}</h3>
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
                      onClick={() => abrirDetalle(pedido.id)}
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
      )}

      {vista === "detalle" && (
        <section aria-label="Detalle de pedido" className="pedidos-seccion">
          <button
            className="pedidos-boton pedidos-boton-texto"
            onClick={() => setVista("pedidos")}
            type="button"
          >
            ← Volver a mis pedidos
          </button>
          {cargandoDetalle ? (
            <EstadoPedidos texto="Cargando el detalle…" />
          ) : errorDetalle ? (
            <EstadoVacio
              titulo="No pudimos abrir este pedido"
              texto={obtenerMensajeErrorPedido(errorDetalle)}
            />
          ) : pedidoDetalle ? (
            <DetalleComprador
              onCancelar={() => setPedidoParaCancelar(pedidoDetalle)}
              pedido={pedidoDetalle}
            />
          ) : null}
        </section>
      )}

      {productoPendiente && (
        <ModalPedido
          labelledBy="cambiar-cooperativa-title"
          onClose={() => setProductoPendiente(null)}
        >
          <p className="pedidos-etiqueta">Un pedido, una cooperativa</p>
          <h3 id="cambiar-cooperativa-title">¿Cambiar de cooperativa?</h3>
          <p>
            El carrito actual es de <strong>{carrito.cooperativaNombre}</strong>
            . Si continuás, se vacía para empezar uno nuevo con{" "}
            <strong>{productoPendiente.producto.cooperativa_nombre}</strong>.
          </p>
          <div className="pedidos-acciones">
            <button
              className="pedidos-boton pedidos-boton-secundario"
              onClick={() => setProductoPendiente(null)}
              type="button"
            >
              Seguir con el carrito actual
            </button>
            <button
              className="pedidos-boton pedidos-boton-principal"
              onClick={reemplazarCarrito}
              type="button"
            >
              Vaciar y agregar producto
            </button>
          </div>
        </ModalPedido>
      )}

      {pedidoParaCancelar && (
        <ModalPedido
          labelledBy="cancelar-pedido-title"
          onClose={() => setPedidoParaCancelar(null)}
        >
          <p className="pedidos-etiqueta">Cancelar pedido</p>
          <h3 id="cancelar-pedido-title">
            ¿Querés cancelar el pedido #{pedidoParaCancelar.id}?
          </h3>
          <p>Solo se puede cancelar mientras el pedido siga recibido.</p>
          <div className="pedidos-acciones">
            <button
              className="pedidos-boton pedidos-boton-secundario"
              disabled={estadoCancelacion.isLoading}
              onClick={() => setPedidoParaCancelar(null)}
              type="button"
            >
              Volver
            </button>
            <button
              className="pedidos-boton pedidos-boton-peligro"
              disabled={estadoCancelacion.isLoading}
              onClick={() => void confirmarCancelacion()}
              type="button"
            >
              {estadoCancelacion.isLoading
                ? "Cancelando…"
                : "Confirmar cancelación"}
            </button>
          </div>
        </ModalPedido>
      )}
    </section>
  )
}

type TarjetaCatalogoProps = {
  producto: ProductoCatalogo
  cantidadEnCarrito: number
  onAgregar: (producto: ProductoCatalogo, cantidad: number) => void
}

const TarjetaCatalogo = ({
  producto,
  cantidadEnCarrito,
  onAgregar,
}: TarjetaCatalogoProps) => {
  const [cantidad, setCantidad] = useState(
    String(Math.min(1, producto.stock_disponible)),
  )
  const cantidadNumerica = cantidadDe(cantidad)
  const cantidadValida =
    esCantidadCarritoValida(cantidadNumerica) &&
    cantidadNumerica <= producto.stock_disponible

  return (
    <li className="catalogo-tarjeta">
      <div className="catalogo-tarjeta-encabezado">
        <div>
          {producto.sku && <p className="catalogo-sku">SKU {producto.sku}</p>}
          <h3>{producto.nombre}</h3>
        </div>
        <span
          className={`catalogo-stock${producto.stock_disponible > 0 ? "" : " catalogo-stock-agotado"}`}
        >
          {producto.stock_disponible > 0 ? "Disponible" : "Sin stock"}
        </span>
      </div>
      <div className="catalogo-meta">
        <p className="catalogo-cooperativa">{producto.cooperativa_nombre}</p>
        {cantidadEnCarrito > 0 && (
          <span className="catalogo-en-carrito">
            En carrito:{" "}
            {new Intl.NumberFormat("es-AR", {
              maximumFractionDigits: 3,
            }).format(cantidadEnCarrito)}
          </span>
        )}
      </div>
      {producto.descripcion && (
        <p className="catalogo-descripcion" title={producto.descripcion}>
          {producto.descripcion}
        </p>
      )}
      <div className="catalogo-pie">
        <div>
          <strong>{formatoPrecioPedido.format(producto.precio)}</strong>
          <span>
            Stock:{" "}
            {new Intl.NumberFormat("es-AR", {
              maximumFractionDigits: 3,
            }).format(producto.stock_disponible)}
          </span>
        </div>
        <div className="catalogo-agregar">
          <label>
            <span className="visualmente-oculto">
              Cantidad de {producto.nombre}
            </span>
            <input
              disabled={producto.stock_disponible <= 0}
              inputMode="decimal"
              max={producto.stock_disponible}
              min="0.001"
              onChange={evento => setCantidad(evento.target.value)}
              step="0.001"
              type="number"
              value={cantidad}
            />
          </label>
          <button
            className="pedidos-boton pedidos-boton-principal"
            disabled={!cantidadValida}
            onClick={() => onAgregar(producto, cantidadNumerica)}
            type="button"
          >
            Agregar
          </button>
        </div>
      </div>
    </li>
  )
}

type LineaCarritoProps = {
  item: ItemCarrito
  onCantidad: (cantidad: number, error: string | null) => void
  onQuitar: () => void
}

const LineaCarrito = ({ item, onCantidad, onQuitar }: LineaCarritoProps) => {
  const [borrador, setBorrador] = useState(String(item.cantidad))
  const guardarCantidad = () => {
    const cantidad = cantidadDe(borrador)
    if (
      !esCantidadCarritoValida(cantidad) ||
      cantidad > item.stock_disponible
    ) {
      setBorrador(String(item.cantidad))
      onCantidad(
        item.cantidad,
        `La cantidad debe ser positiva, tener hasta tres decimales y no superar el stock de ${item.stock_disponible}.`,
      )
      return
    }
    onCantidad(cantidad, null)
  }

  return (
    <li className="carrito-linea">
      <div className="carrito-linea-producto">
        <h3>{item.nombre}</h3>
        <p>{formatoPrecioPedido.format(item.precio)} por unidad</p>
      </div>
      <label className="carrito-cantidad">
        <span>Cantidad</span>
        <input
          aria-label={`Cantidad de ${item.nombre}`}
          inputMode="decimal"
          max={item.stock_disponible}
          min="0.001"
          onBlur={guardarCantidad}
          onChange={evento => setBorrador(evento.target.value)}
          step="0.001"
          type="number"
          value={borrador}
        />
      </label>
      <strong className="carrito-subtotal">
        {formatoPrecioPedido.format(item.precio * item.cantidad)}
      </strong>
      <button
        aria-label={`Quitar ${item.nombre}`}
        className="pedidos-boton pedidos-boton-texto"
        onClick={onQuitar}
        type="button"
      >
        Quitar
      </button>
    </li>
  )
}

type DetalleCompradorProps = {
  pedido: PedidoDetalle
  onCancelar: () => void
}

const DetalleComprador = ({ pedido, onCancelar }: DetalleCompradorProps) => (
  <article className="pedido-detalle">
    <header className="pedido-detalle-encabezado">
      <div>
        <p className="pedidos-etiqueta">Pedido #{pedido.id}</p>
        <h3>{pedido.cooperativa_nombre}</h3>
        <time dateTime={pedido.creado_en}>
          {formatoFechaPedido.format(new Date(pedido.creado_en))}
        </time>
      </div>
      <EstadoPedido estado={pedido.estado} />
    </header>
    <ul className="pedido-lineas">
      {pedido.items.map(item => (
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
      <strong>{formatoPrecioPedido.format(pedido.total)}</strong>
    </div>
    {pedido.estado === "recibido" && (
      <button
        className="pedidos-boton pedidos-boton-peligro"
        onClick={onCancelar}
        type="button"
      >
        Cancelar pedido
      </button>
    )}
  </article>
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

type ModalPedidoProps = {
  labelledBy: string
  onClose: () => void
  children: ReactNode
}

const ModalPedido = ({ labelledBy, onClose, children }: ModalPedidoProps) => {
  const dialogoRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialogo = dialogoRef.current
    if (dialogo && !dialogo.open) {
      dialogo.showModal()
    }
  }, [])

  return (
    <dialog
      aria-labelledby={labelledBy}
      className="pedidos-modal"
      onClose={onClose}
      ref={dialogoRef}
    >
      {children}
    </dialog>
  )
}

const EstadoPedidos = ({ texto }: { texto: string }) => (
  <output className="pedidos-cargando">
    <span aria-hidden="true" className="indicador-carga" />
    {texto}
  </output>
)

const EstadoPedido = ({ estado }: { estado: PedidoDetalle["estado"] }) => (
  <span className={`pedido-estado pedido-estado-${estado}`}>
    {etiquetaEstadoPedido(estado)}
  </span>
)
