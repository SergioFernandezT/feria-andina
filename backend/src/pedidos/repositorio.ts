import type {
    DatosAplicacion,
    DetallePedidoDato,
    EstadoPedido,
    MovimientoStockDato,
    PedidoDato,
    TipoMovimientoStock,
} from '../database/modelos';
import type { RepositorioDatos } from '../database/repositorioDatos';

export interface ItemPedidoNuevo {
    producto_id: number;
    cantidad: number;
}

export interface ItemPedidoRespuesta {
    producto_id: number;
    nombre_producto: string;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
}

export interface PedidoResumen {
    id: number;
    cooperativa_id: number;
    cooperativa_nombre: string;
    estado: EstadoPedido;
    creado_en: string;
    total: number;
}

export interface PedidoDetalle extends PedidoResumen {
    items: ItemPedidoRespuesta[];
}

export interface PedidoResumenCooperativa extends PedidoResumen {
    cliente_nombre: string;
}

export interface PedidoDetalleCooperativa extends PedidoDetalle {
    cliente_nombre: string;
}

export type ResultadoCrearPedido =
    | { estado: 'creado'; pedido: PedidoDetalle }
    | { estado: 'producto_no_disponible' }
    | { estado: 'cooperativas_distintas' }
    | { estado: 'stock_insuficiente' };

export type ResultadoActualizarPedido =
    | { estado: 'actualizado'; pedido: PedidoDetalleCooperativa }
    | { estado: 'no_encontrado' }
    | { estado: 'transicion_invalida' };

export type ResultadoCancelarPedido =
    | { estado: 'cancelado'; pedido: PedidoDetalle }
    | { estado: 'no_encontrado' }
    | { estado: 'no_cancelable' };

export interface ProductoCatalogo {
    id: number;
    cooperativa_id: number;
    cooperativa_nombre: string;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: number;
    stock_disponible: number;
}

export interface RepositorioPedidos {
    listarCatalogo(): Promise<ProductoCatalogo[]>;
    listarComprador(clienteId: number): Promise<PedidoResumen[]>;
    obtenerComprador(pedidoId: number, clienteId: number): Promise<PedidoDetalle | undefined>;
    listarCooperativa(
        cooperativaId: number,
        estado?: EstadoPedido,
    ): Promise<PedidoResumenCooperativa[]>;
    obtenerCooperativa(
        pedidoId: number,
        cooperativaId: number,
    ): Promise<PedidoDetalleCooperativa | undefined>;
    crear(
        clienteId: number,
        items: readonly ItemPedidoNuevo[],
    ): Promise<ResultadoCrearPedido>;
    cancelar(pedidoId: number, clienteId: number): Promise<ResultadoCancelarPedido>;
    cambiarEstado(
        pedidoId: number,
        cooperativaId: number,
        estado: 'preparado' | 'entregado',
    ): Promise<ResultadoActualizarPedido>;
}

const TIPOS_MOVIMIENTO_PEDIDO: readonly TipoMovimientoStock[] = [
    'pedido',
    'cancelacion_pedido',
];

export function crearRepositorioPedidos(repositorioDatos: RepositorioDatos) {
    function obtenerCooperativaNombre(datos: DatosAplicacion, cooperativaId: number): string {
        const cooperativa = datos.cooperativas.find((item) => item.id === cooperativaId);
        if (!cooperativa) {
            throw new Error(`No existe la cooperativa ${cooperativaId} del pedido`);
        }

        return cooperativa.nombre;
    }

    function obtenerNombreCliente(datos: DatosAplicacion, clienteId: number): string {
        const cliente = datos.clientes.find((item) => item.id === clienteId);
        const usuario = cliente
            ? datos.usuarios.find((item) => item.id === cliente.usuario_id)
            : undefined;
        if (!usuario) {
            throw new Error(`No existe el comprador ${clienteId} del pedido`);
        }

        return usuario.nombre;
    }

    function detallePedido(datos: DatosAplicacion, pedido: PedidoDato): PedidoDetalle {
        const cooperativaNombre = obtenerCooperativaNombre(datos, pedido.cooperativa_id);
        const lineas = datos.detalle_pedido
            .filter(
                (item) =>
                    item.pedido_id === pedido.id &&
                    item.cooperativa_id === pedido.cooperativa_id,
            )
            .sort((a, b) => a.id - b.id)
            .map((item) => ({
                producto_id: item.producto_id,
                nombre_producto: item.nombre_producto,
                cantidad: item.cantidad,
                precio_unitario: item.precio_unitario,
                subtotal: item.subtotal,
            }));

        if (lineas.length === 0) {
            throw new Error(`El pedido ${pedido.id} no tiene detalles`);
        }

        return {
            id: pedido.id,
            cooperativa_id: pedido.cooperativa_id,
            cooperativa_nombre: cooperativaNombre,
            estado: pedido.estado,
            creado_en: pedido.creado_en,
            total: redondearMoneda(lineas.reduce((total, item) => total + item.subtotal, 0)),
            items: lineas,
        };
    }

    function resumenComprador(datos: DatosAplicacion, pedido: PedidoDato): PedidoResumen {
        const detalle = detallePedido(datos, pedido);
        const { items: _items, ...resumen } = detalle;
        return resumen;
    }

    function detalleCooperativa(
        datos: DatosAplicacion,
        pedido: PedidoDato,
    ): PedidoDetalleCooperativa {
        return {
            ...detallePedido(datos, pedido),
            cliente_nombre: obtenerNombreCliente(datos, pedido.cliente_id),
        };
    }

    function resumenCooperativa(
        datos: DatosAplicacion,
        pedido: PedidoDato,
    ): PedidoResumenCooperativa {
        return {
            ...resumenComprador(datos, pedido),
            cliente_nombre: obtenerNombreCliente(datos, pedido.cliente_id),
        };
    }

    function siguienteId(items: readonly { id: number }[], entidad: string): number {
        const id = items.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1;
        if (!Number.isSafeInteger(id)) {
            throw new Error(`No se pudo generar un ID de ${entidad} válido`);
        }

        return id;
    }

    function crearMovimiento(
        id: number,
        pedido: PedidoDato,
        productoId: number,
        tipo: TipoMovimientoStock,
        variacion: number,
        creadoEn: string,
    ): MovimientoStockDato {
        if (!TIPOS_MOVIMIENTO_PEDIDO.includes(tipo)) {
            throw new Error(`Tipo de movimiento de pedido inválido: ${tipo}`);
        }

        return {
            id,
            cooperativa_id: pedido.cooperativa_id,
            producto_id: productoId,
            venta_id: null,
            pedido_id: pedido.id,
            tipo,
            variacion,
            creado_en: creadoEn,
        };
    }

    return {
        async listarCatalogo(): Promise<ProductoCatalogo[]> {
            const datos = repositorioDatos.obtener();
            return datos.productos
                .filter((producto) => producto.activo)
                .map((producto) => {
                    const cooperativaNombre = obtenerCooperativaNombre(
                        datos,
                        producto.cooperativa_id,
                    );
                    const existencia = datos.existencias.find(
                        (item) =>
                            item.producto_id === producto.id &&
                            item.cooperativa_id === producto.cooperativa_id,
                    );

                    return {
                        id: producto.id,
                        cooperativa_id: producto.cooperativa_id,
                        cooperativa_nombre: cooperativaNombre,
                        sku: producto.sku,
                        nombre: producto.nombre,
                        descripcion: producto.descripcion,
                        precio: producto.precio,
                        stock_disponible: existencia?.cantidad ?? 0,
                    };
                });
        },

        async listarComprador(clienteId: number): Promise<PedidoResumen[]> {
            const datos = repositorioDatos.obtener();
            return datos.pedidos
                .filter((pedido) => pedido.cliente_id === clienteId)
                .sort(ordenarPedidos)
                .map((pedido) => resumenComprador(datos, pedido));
        },

        async obtenerComprador(
            pedidoId: number,
            clienteId: number,
        ): Promise<PedidoDetalle | undefined> {
            const datos = repositorioDatos.obtener();
            const pedido = datos.pedidos.find(
                (item) => item.id === pedidoId && item.cliente_id === clienteId,
            );
            return pedido ? detallePedido(datos, pedido) : undefined;
        },

        async listarCooperativa(
            cooperativaId: number,
            estado?: EstadoPedido,
        ): Promise<PedidoResumenCooperativa[]> {
            const datos = repositorioDatos.obtener();
            return datos.pedidos
                .filter(
                    (pedido) =>
                        pedido.cooperativa_id === cooperativaId &&
                        (estado === undefined || pedido.estado === estado),
                )
                .sort(ordenarPedidos)
                .map((pedido) => resumenCooperativa(datos, pedido));
        },

        async obtenerCooperativa(
            pedidoId: number,
            cooperativaId: number,
        ): Promise<PedidoDetalleCooperativa | undefined> {
            const datos = repositorioDatos.obtener();
            const pedido = datos.pedidos.find(
                (item) =>
                    item.id === pedidoId && item.cooperativa_id === cooperativaId,
            );
            return pedido ? detalleCooperativa(datos, pedido) : undefined;
        },

        crear(
            clienteId: number,
            items: readonly ItemPedidoNuevo[],
        ): Promise<ResultadoCrearPedido> {
            return repositorioDatos.ejecutar<ResultadoCrearPedido>(async (datos) => {
                const productos = items.map((item) =>
                    datos.productos.find(
                        (producto) =>
                            producto.id === item.producto_id && producto.activo,
                    ),
                );
                if (productos.some((producto) => producto === undefined)) {
                    return { resultado: { estado: 'producto_no_disponible' } };
                }

                const productosValidos = productos.filter(
                    (producto) => producto !== undefined,
                );
                const cooperativaIds = new Set(
                    productosValidos.map((producto) => producto.cooperativa_id),
                );
                if (cooperativaIds.size !== 1) {
                    return { resultado: { estado: 'cooperativas_distintas' } };
                }

                const cooperativaId = productosValidos[0].cooperativa_id;
                const lineas = items.map((item, indice) => {
                    const producto = productosValidos[indice];
                    const existencia = datos.existencias.find(
                        (actual) =>
                            actual.producto_id === producto.id &&
                            actual.cooperativa_id === cooperativaId,
                    );
                    return { item, producto, existencia };
                });
                if (
                    lineas.some(
                        ({ item, existencia }) =>
                            !existencia ||
                            milunidades(existencia.cantidad) < milunidades(item.cantidad),
                    )
                ) {
                    return { resultado: { estado: 'stock_insuficiente' } };
                }

                const creadoEn = new Date().toISOString();
                const pedido: PedidoDato = {
                    id: siguienteId(datos.pedidos, 'pedido'),
                    cooperativa_id: cooperativaId,
                    cliente_id: clienteId,
                    estado: 'recibido',
                    creado_en: creadoEn,
                    actualizado_en: creadoEn,
                };
                let detalleId = datos.detalle_pedido.reduce(
                    (maximo, item) => Math.max(maximo, item.id),
                    0,
                );
                let movimientoId = datos.movimientos_stock.reduce(
                    (maximo, item) => Math.max(maximo, item.id),
                    0,
                );
                const detalles: DetallePedidoDato[] = [];
                const movimientos: MovimientoStockDato[] = [];

                for (const { item, producto } of lineas) {
                    const subtotal = redondearMoneda(producto.precio * item.cantidad);
                    detalles.push({
                        id: ++detalleId,
                        cooperativa_id: cooperativaId,
                        pedido_id: pedido.id,
                        producto_id: producto.id,
                        nombre_producto: producto.nombre,
                        cantidad: item.cantidad,
                        precio_unitario: producto.precio,
                        subtotal,
                    });
                    movimientos.push(
                        crearMovimiento(
                            ++movimientoId,
                            pedido,
                            producto.id,
                            'pedido',
                            -item.cantidad,
                            creadoEn,
                        ),
                    );
                }

                const cantidadesSolicitadas = new Map(
                    lineas.map(({ item }) => [item.producto_id, milunidades(item.cantidad)]),
                );
                const siguiente: DatosAplicacion = {
                    ...datos,
                    pedidos: [...datos.pedidos, pedido],
                    detalle_pedido: [...datos.detalle_pedido, ...detalles],
                    existencias: datos.existencias.map((existencia) => {
                        if (
                            existencia.cooperativa_id !== cooperativaId ||
                            !cantidadesSolicitadas.has(existencia.producto_id)
                        ) {
                            return existencia;
                        }

                        const restante =
                            milunidades(existencia.cantidad) -
                            (cantidadesSolicitadas.get(existencia.producto_id) ?? 0);
                        return { ...existencia, cantidad: restante / 1000 };
                    }),
                    movimientos_stock: [...datos.movimientos_stock, ...movimientos],
                };

                return {
                    resultado: {
                        estado: 'creado',
                        pedido: detallePedido(siguiente, pedido),
                    },
                    datosSiguientes: siguiente,
                };
            });
        },

        cancelar(
            pedidoId: number,
            clienteId: number,
        ): Promise<ResultadoCancelarPedido> {
            return repositorioDatos.ejecutar<ResultadoCancelarPedido>(async (datos) => {
                const pedidoActual = datos.pedidos.find(
                    (item) => item.id === pedidoId && item.cliente_id === clienteId,
                );
                if (!pedidoActual) {
                    return { resultado: { estado: 'no_encontrado' } };
                }
                if (pedidoActual.estado !== 'recibido') {
                    return { resultado: { estado: 'no_cancelable' } };
                }

                const detalles = datos.detalle_pedido.filter(
                    (item) =>
                        item.pedido_id === pedidoId &&
                        item.cooperativa_id === pedidoActual.cooperativa_id,
                );
                if (detalles.length === 0) {
                    throw new Error(`El pedido ${pedidoId} no tiene detalles para cancelar`);
                }

                const existenciasActualizadas = new Map<number, number>();
                for (const detalle of detalles) {
                    const existencia = datos.existencias.find(
                        (item) =>
                            item.producto_id === detalle.producto_id &&
                            item.cooperativa_id === pedidoActual.cooperativa_id,
                    );
                    if (!existencia) {
                        throw new Error(
                            `No existe stock para el producto ${detalle.producto_id} del pedido ${pedidoId}`,
                        );
                    }

                    const anterior =
                        existenciasActualizadas.get(detalle.producto_id) ??
                        milunidades(existencia.cantidad);
                    existenciasActualizadas.set(
                        detalle.producto_id,
                        anterior + milunidades(detalle.cantidad),
                    );
                }

                const actualizadoEn = new Date().toISOString();
                const pedidoActualizado: PedidoDato = {
                    ...pedidoActual,
                    estado: 'cancelado',
                    actualizado_en: actualizadoEn,
                };
                let movimientoId = datos.movimientos_stock.reduce(
                    (maximo, item) => Math.max(maximo, item.id),
                    0,
                );
                const movimientos = detalles.map((detalle) =>
                    crearMovimiento(
                        ++movimientoId,
                        pedidoActualizado,
                        detalle.producto_id,
                        'cancelacion_pedido',
                        detalle.cantidad,
                        actualizadoEn,
                    ),
                );
                const siguiente: DatosAplicacion = {
                    ...datos,
                    pedidos: datos.pedidos.map((item) =>
                        item.id === pedidoId ? pedidoActualizado : item,
                    ),
                    existencias: datos.existencias.map((existencia) => {
                        const cantidad = existenciasActualizadas.get(
                            existencia.producto_id,
                        );
                        if (
                            existencia.cooperativa_id !== pedidoActualizado.cooperativa_id ||
                            cantidad === undefined
                        ) {
                            return existencia;
                        }

                        return { ...existencia, cantidad: cantidad / 1000 };
                    }),
                    movimientos_stock: [...datos.movimientos_stock, ...movimientos],
                };

                return {
                    resultado: {
                        estado: 'cancelado',
                        pedido: detallePedido(siguiente, pedidoActualizado),
                    },
                    datosSiguientes: siguiente,
                };
            });
        },

        cambiarEstado(
            pedidoId: number,
            cooperativaId: number,
            estado: 'preparado' | 'entregado',
        ): Promise<ResultadoActualizarPedido> {
            return repositorioDatos.ejecutar<ResultadoActualizarPedido>(async (datos) => {
                const pedidoActual = datos.pedidos.find(
                    (item) =>
                        item.id === pedidoId && item.cooperativa_id === cooperativaId,
                );
                if (!pedidoActual) {
                    return { resultado: { estado: 'no_encontrado' } };
                }

                const transicionPermitida =
                    (pedidoActual.estado === 'recibido' && estado === 'preparado') ||
                    (pedidoActual.estado === 'preparado' && estado === 'entregado');
                if (!transicionPermitida) {
                    return { resultado: { estado: 'transicion_invalida' } };
                }

                const actualizadoEn = new Date().toISOString();
                const pedidoActualizado: PedidoDato = {
                    ...pedidoActual,
                    estado,
                    actualizado_en: actualizadoEn,
                };
                const siguiente: DatosAplicacion = {
                    ...datos,
                    pedidos: datos.pedidos.map((item) =>
                        item.id === pedidoId ? pedidoActualizado : item,
                    ),
                };

                return {
                    resultado: {
                        estado: 'actualizado',
                        pedido: detalleCooperativa(siguiente, pedidoActualizado),
                    },
                    datosSiguientes: siguiente,
                };
            });
        },
    };
}

function ordenarPedidos(a: PedidoDato, b: PedidoDato): number {
    return b.creado_en.localeCompare(a.creado_en) || b.id - a.id;
}

function milunidades(cantidad: number): number {
    return Math.round(cantidad * 1000);
}

function redondearMoneda(valor: number): number {
    return Math.round((valor + Number.EPSILON) * 100) / 100;
}
