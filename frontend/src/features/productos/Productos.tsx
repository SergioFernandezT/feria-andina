import { useMemo, useState, type FormEvent } from "react"
import {
  useCrearProductoMutation,
  useDarDeBajaProductoMutation,
  useListarProductosQuery,
  useModificarProductoMutation,
  type Producto,
  type ProductoNuevo,
} from "./productosApi"
import "./Productos.css"

type Props = {
  rol: "admin" | "vendedor"
}

type FormularioProducto =
  | { tipo: "nuevo" }
  | { tipo: "editar"; producto: Producto }

const formatoPrecio = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
})

export const Productos = ({ rol }: Props) => {
  const esAdmin = rol === "admin"
  const [incluirInactivos, setIncluirInactivos] = useState(esAdmin)
  const [busqueda, setBusqueda] = useState("")
  const [formulario, setFormulario] = useState<FormularioProducto | null>(null)
  const [productoParaBaja, setProductoParaBaja] = useState<Producto | null>(
    null,
  )
  const [errorOperacion, setErrorOperacion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const {
    data: productos = [],
    error: errorListado,
    isFetching,
    isLoading,
    refetch,
  } = useListarProductosQuery(esAdmin && incluirInactivos)
  const [crearProducto, estadoCreacion] = useCrearProductoMutation()
  const [modificarProducto, estadoModificacion] = useModificarProductoMutation()
  const [darDeBajaProducto, estadoBaja] = useDarDeBajaProductoMutation()
  const guardando = estadoCreacion.isLoading || estadoModificacion.isLoading

  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase("es")
    if (!texto) {
      return productos
    }

    return productos.filter(producto =>
      [producto.nombre, producto.sku, producto.descripcion]
        .filter((valor): valor is string => Boolean(valor))
        .some(valor => valor.toLocaleLowerCase("es").includes(texto)),
    )
  }, [busqueda, productos])

  const abrirFormulario = (nuevoFormulario: FormularioProducto) => {
    setErrorOperacion(null)
    setAviso(null)
    setFormulario(nuevoFormulario)
  }

  const guardarProducto = async (datos: ProductoNuevo) => {
    setErrorOperacion(null)
    setAviso(null)

    try {
      if (formulario?.tipo === "editar") {
        await modificarProducto({
          productoId: formulario.producto.id,
          cambios: datos,
        }).unwrap()
        setAviso("Los cambios del producto se guardaron.")
      } else {
        await crearProducto(datos).unwrap()
        setAviso("El producto se agregó al catálogo.")
      }
      setFormulario(null)
    } catch (error) {
      setErrorOperacion(obtenerMensajeError(error))
    }
  }

  const confirmarBaja = async () => {
    if (!productoParaBaja) {
      return
    }

    setErrorOperacion(null)
    setAviso(null)
    try {
      await darDeBajaProducto(productoParaBaja.id).unwrap()
      setAviso(`“${productoParaBaja.nombre}” se dio de baja.`)
      setProductoParaBaja(null)
    } catch (error) {
      setErrorOperacion(obtenerMensajeError(error))
    }
  }

  const reactivarProducto = async (producto: Producto) => {
    setErrorOperacion(null)
    setAviso(null)
    try {
      await modificarProducto({
        productoId: producto.id,
        cambios: { activo: true },
      }).unwrap()
      setAviso(`“${producto.nombre}” volvió a estar activo.`)
    } catch (error) {
      setErrorOperacion(obtenerMensajeError(error))
    }
  }

  return (
    <section aria-labelledby="productos-title" className="productos">
      <header className="productos-encabezado">
        <div>
          <p className="productos-etiqueta">
            {esAdmin ? "Gestión de catálogo" : "Catálogo de la cooperativa"}
          </p>
          <h2 id="productos-title">Productos</h2>
          <p className="productos-resumen">
            {esAdmin
              ? "Administrá los productos que ofrece tu cooperativa."
              : "Consultá los productos disponibles de tu cooperativa."}
          </p>
        </div>
        {esAdmin && (
          <button
            className="producto-boton producto-boton-principal"
            onClick={() => abrirFormulario({ tipo: "nuevo" })}
            type="button"
          >
            Nuevo producto
          </button>
        )}
      </header>

      <div className="productos-filtros">
        <label className="productos-busqueda">
          <span>Buscar productos</span>
          <input
            onChange={evento => setBusqueda(evento.target.value)}
            placeholder="Nombre, SKU o descripción"
            type="search"
            value={busqueda}
          />
        </label>
        {esAdmin && (
          <label className="productos-inactivos">
            <input
              checked={incluirInactivos}
              onChange={evento => setIncluirInactivos(evento.target.checked)}
              type="checkbox"
            />
            <span>Incluir dados de baja</span>
          </label>
        )}
      </div>

      {errorOperacion && (
        <p className="productos-mensaje productos-mensaje-error" role="alert">
          {errorOperacion}
        </p>
      )}
      {aviso && (
        <output className="productos-mensaje productos-mensaje-exito">
          {aviso}
        </output>
      )}

      {isLoading ? (
        <output className="productos-cargando">
          <span aria-hidden="true" className="indicador-carga" />
          <span>Cargando productos…</span>
        </output>
      ) : errorListado ? (
        <div className="productos-vacio">
          <h3>No pudimos cargar el catálogo</h3>
          <p>{obtenerMensajeError(errorListado)}</p>
          <button
            className="producto-boton producto-boton-secundario"
            disabled={isFetching}
            onClick={() => void refetch()}
            type="button"
          >
            {isFetching ? "Actualizando…" : "Intentar nuevamente"}
          </button>
        </div>
      ) : productosFiltrados.length === 0 ? (
        <div className="productos-vacio">
          <h3>
            {busqueda
              ? "No encontramos coincidencias"
              : "Todavía no hay productos"}
          </h3>
          <p>
            {busqueda
              ? "Probá con otro nombre, SKU o descripción."
              : esAdmin
                ? "Agregá el primer producto para empezar a completar el catálogo."
                : "Los productos disponibles aparecerán acá cuando se publiquen."}
          </p>
        </div>
      ) : (
        <>
          <p className="productos-conteo" aria-live="polite">
            {productosFiltrados.length}{" "}
            {productosFiltrados.length === 1 ? "producto" : "productos"}
          </p>
          <ul className="productos-lista">
            {productosFiltrados.map(producto => (
              <li className="producto-tarjeta" key={producto.id}>
                <div className="producto-tarjeta-cabecera">
                  <div>
                    <p className="producto-sku">
                      {producto.sku ? `SKU ${producto.sku}` : "Sin SKU"}
                    </p>
                    <h3>{producto.nombre}</h3>
                  </div>
                  <span
                    className={`producto-estado ${producto.activo ? "producto-estado-activo" : "producto-estado-inactivo"}`}
                  >
                    {producto.activo ? "Activo" : "Dado de baja"}
                  </span>
                </div>

                {producto.descripcion && (
                  <p className="producto-descripcion">{producto.descripcion}</p>
                )}

                <dl className="producto-datos">
                  <div>
                    <dt>Precio</dt>
                    <dd>{formatoPrecio.format(producto.precio)}</dd>
                  </div>
                  <div>
                    <dt>Stock</dt>
                    <dd>{producto.stock}</dd>
                  </div>
                </dl>

                {esAdmin && (
                  <div className="producto-acciones">
                    <button
                      className="producto-boton producto-boton-secundario"
                      onClick={() =>
                        abrirFormulario({ tipo: "editar", producto })
                      }
                      type="button"
                    >
                      Editar
                    </button>
                    {producto.activo ? (
                      <button
                        className="producto-boton producto-boton-peligro"
                        onClick={() => {
                          setErrorOperacion(null)
                          setAviso(null)
                          setProductoParaBaja(producto)
                        }}
                        type="button"
                      >
                        Dar de baja
                      </button>
                    ) : (
                      <button
                        className="producto-boton producto-boton-secundario"
                        disabled={estadoModificacion.isLoading}
                        onClick={() => void reactivarProducto(producto)}
                        type="button"
                      >
                        Reactivar
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {formulario && (
        <FormularioProducto
          guardando={guardando}
          onCancelar={() => setFormulario(null)}
          onGuardar={guardarProducto}
          producto={formulario.tipo === "editar" ? formulario.producto : null}
        />
      )}
      {productoParaBaja && (
        <div className="producto-modal-fondo">
          <dialog
            aria-labelledby="confirmar-baja-title"
            aria-modal="true"
            className="producto-modal producto-modal-confirmacion"
            open
          >
            <p className="productos-etiqueta">Baja lógica</p>
            <h2 id="confirmar-baja-title">¿Dar de baja este producto?</h2>
            <p>
              <strong>{productoParaBaja.nombre}</strong> dejará de aparecer en
              el catálogo de vendedores. El registro y sus referencias se
              conservarán.
            </p>
            <div className="producto-formulario-acciones">
              <button
                className="producto-boton producto-boton-secundario"
                onClick={() => setProductoParaBaja(null)}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="producto-boton producto-boton-peligro"
                disabled={estadoBaja.isLoading}
                onClick={() => void confirmarBaja()}
                type="button"
              >
                {estadoBaja.isLoading ? "Dando de baja…" : "Confirmar baja"}
              </button>
            </div>
          </dialog>
        </div>
      )}
    </section>
  )
}

type PropsFormulario = {
  guardando: boolean
  onCancelar: () => void
  onGuardar: (datos: ProductoNuevo) => Promise<void>
  producto: Producto | null
}

const FormularioProducto = ({
  guardando,
  onCancelar,
  onGuardar,
  producto,
}: PropsFormulario) => {
  const [nombre, setNombre] = useState(producto?.nombre ?? "")
  const [sku, setSku] = useState(producto?.sku ?? "")
  const [descripcion, setDescripcion] = useState(producto?.descripcion ?? "")
  const [precio, setPrecio] = useState(producto ? String(producto.precio) : "")

  const enviarFormulario = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    void onGuardar({
      nombre: nombre.trim(),
      sku: sku.trim() || null,
      descripcion: descripcion.trim() || null,
      precio: Number(precio),
    })
  }

  return (
    <div className="producto-modal-fondo">
      <dialog
        aria-labelledby="formulario-producto-title"
        aria-modal="true"
        className="producto-modal"
        open
      >
        <p className="productos-etiqueta">
          {producto ? "Editar catálogo" : "Nuevo artículo"}
        </p>
        <h2 id="formulario-producto-title">
          {producto ? "Editar producto" : "Agregar producto"}
        </h2>
        <form className="producto-formulario" onSubmit={enviarFormulario}>
          <label>
            <span>Nombre</span>
            <input
              autoFocus
              maxLength={120}
              onChange={evento => setNombre(evento.target.value)}
              required
              value={nombre}
            />
          </label>
          <label>
            <span>Precio</span>
            <input
              min="0"
              onChange={evento => setPrecio(evento.target.value)}
              required
              step="0.01"
              type="number"
              value={precio}
            />
          </label>
          <label>
            <span>
              SKU <small>(opcional)</small>
            </span>
            <input
              maxLength={60}
              onChange={evento => setSku(evento.target.value)}
              value={sku}
            />
          </label>
          <label className="producto-campo-descripcion">
            <span>
              Descripción <small>(opcional)</small>
            </span>
            <textarea
              maxLength={500}
              onChange={evento => setDescripcion(evento.target.value)}
              rows={3}
              value={descripcion}
            />
          </label>
          <div className="producto-formulario-acciones">
            <button
              className="producto-boton producto-boton-secundario"
              disabled={guardando}
              onClick={onCancelar}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="producto-boton producto-boton-principal"
              disabled={guardando}
              type="submit"
            >
              {guardando
                ? "Guardando…"
                : producto
                  ? "Guardar cambios"
                  : "Crear producto"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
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
