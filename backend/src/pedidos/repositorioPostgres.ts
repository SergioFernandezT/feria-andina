import type { Pool, PoolClient } from 'pg';
import {
    convertirNumeroDecimal,
    convertirNumeroSeguro,
    ejecutarTransaccion,
} from '../database/postgres';
import type { EstadoPedido } from '../database/modelos';
import type {
    ItemPedidoNuevo,
    PedidoDetalle,
    PedidoDetalleCooperativa,
    PedidoResumen,
    PedidoResumenCooperativa,
    ProductoCatalogo,
    RepositorioPedidos,
    ResultadoActualizarPedido,
    ResultadoCancelarPedido,
    ResultadoCrearPedido,
} from './repositorio';

interface ProductoCatalogoRow {
    id: string;
    cooperativa_id: string;
    cooperativa_nombre: string;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: string;
    stock_disponible: string;
}

interface PedidoHeaderRow {
    id: string;
    cooperativa_id: string;
    cooperativa_nombre: string;
    cliente_id: string;
    estado: string;
    creado_en: Date | string;
    total?: string;
    cliente_nombre?: string;
}

interface DetallePedidoRow {
    producto_id: string;
    nombre_producto: string;
    cantidad: string;
    precio_unitario: string;
    subtotal: string;
}

interface ProductoPedidoRow {
    id: string;
    cooperativa_id: string;
    nombre: string;
    precio: string;
}

interface ExistenciaRow {
    producto_id: string;
    cantidad: string;
}

interface PedidoCreadoRow {
    id: string;
}

const CONSULTA_DETALLE_PEDIDO = `
    SELECT producto_id, nombre_producto, cantidad::text AS cantidad,
           precio_unitario::text AS precio_unitario, subtotal::text AS subtotal
    FROM detalle_pedido
    WHERE cooperativa_id = $1 AND pedido_id = $2
    ORDER BY id`;

export function crearRepositorioPedidosPostgres(pool: Pool): RepositorioPedidos {
    return {
        async listarCatalogo(): Promise<ProductoCatalogo[]> {
            const resultado = await pool.query<ProductoCatalogoRow>(
                `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre,
                        p.sku, p.nombre, p.descripcion, p.precio::text AS precio,
                        COALESCE(e.cantidad, 0)::text AS stock_disponible
                 FROM productos p
                 JOIN cooperativas c ON c.id = p.cooperativa_id
                 LEFT JOIN existencias e
                   ON e.cooperativa_id = p.cooperativa_id
                  AND e.producto_id = p.id
                 WHERE p.activo = true
                 ORDER BY p.cooperativa_id, p.id`,
            );
            return resultado.rows.map(mapearCatalogo);
        },

        async listarComprador(clienteId): Promise<PedidoResumen[]> {
            const resultado = await pool.query<PedidoHeaderRow>(
                `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre,
                        p.cliente_id, p.estado, p.creado_en, t.total::text AS total
                 FROM pedidos p
                 JOIN cooperativas c ON c.id = p.cooperativa_id
                 JOIN totales_pedidos t
                   ON t.cooperativa_id = p.cooperativa_id AND t.pedido_id = p.id
                 WHERE p.cliente_id = $1
                 ORDER BY p.creado_en DESC, p.id DESC`,
                [clienteId],
            );
            return resultado.rows.map(mapearResumenComprador);
        },

        async obtenerComprador(pedidoId, clienteId): Promise<PedidoDetalle | undefined> {
            const pedido = await consultarPedido(
                pool,
                `p.id = $1 AND p.cliente_id = $2`,
                [pedidoId, clienteId],
            );
            return pedido ? pedido.detalle : undefined;
        },

        async listarCooperativa(
            cooperativaId,
            estado,
        ): Promise<PedidoResumenCooperativa[]> {
            const resultado = await pool.query<PedidoHeaderRow>(
                `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre,
                        p.cliente_id, p.estado, p.creado_en, t.total::text AS total,
                        u.nombre AS cliente_nombre
                 FROM pedidos p
                 JOIN cooperativas c ON c.id = p.cooperativa_id
                 JOIN clientes cl ON cl.id = p.cliente_id
                 JOIN usuarios u ON u.id = cl.usuario_id
                 JOIN totales_pedidos t
                   ON t.cooperativa_id = p.cooperativa_id AND t.pedido_id = p.id
                 WHERE p.cooperativa_id = $1
                   AND ($2::text IS NULL OR p.estado = $2)
                 ORDER BY p.creado_en DESC, p.id DESC`,
                [cooperativaId, estado ?? null],
            );
            return resultado.rows.map(mapearResumenCooperativa);
        },

        async obtenerCooperativa(
            pedidoId,
            cooperativaId,
        ): Promise<PedidoDetalleCooperativa | undefined> {
            const pedido = await consultarPedido(
                pool,
                `p.id = $1 AND p.cooperativa_id = $2`,
                [pedidoId, cooperativaId],
                true,
            );
            return pedido?.detalleCooperativa;
        },

        async crear(clienteId, items): Promise<ResultadoCrearPedido> {
            return ejecutarTransaccion(pool, async (cliente) => {
                const idsProducto = items.map((item) => item.producto_id);
                const productosResultado = await cliente.query<ProductoPedidoRow>(
                    `SELECT id, cooperativa_id, nombre, precio::text AS precio
                     FROM productos
                     WHERE id = ANY($1::bigint[]) AND activo = true
                     ORDER BY id
                     FOR UPDATE`,
                    [idsProducto],
                );
                if (productosResultado.rows.length !== items.length) {
                    return { estado: 'producto_no_disponible' };
                }

                const cooperativas = new Set(
                    productosResultado.rows.map((producto) => producto.cooperativa_id),
                );
                if (cooperativas.size !== 1) {
                    return { estado: 'cooperativas_distintas' };
                }

                const cooperativaIdTexto = productosResultado.rows[0].cooperativa_id;
                const cooperativaId = convertirNumeroSeguro(
                    cooperativaIdTexto,
                    'productos.cooperativa_id',
                );
                const existenciasResultado = await cliente.query<ExistenciaRow>(
                    `SELECT producto_id, cantidad::text AS cantidad
                     FROM existencias
                     WHERE cooperativa_id = $1 AND producto_id = ANY($2::bigint[])
                     ORDER BY producto_id
                     FOR UPDATE`,
                    [cooperativaId, idsProducto],
                );
                const existencias = new Map(
                    existenciasResultado.rows.map((fila) => [
                        convertirNumeroSeguro(fila.producto_id, 'existencias.producto_id'),
                        convertirNumeroDecimal(fila.cantidad),
                    ]),
                );
                const productosPorId = new Map(
                    productosResultado.rows.map((producto) => [
                        convertirNumeroSeguro(producto.id, 'productos.id'),
                        producto,
                    ]),
                );
                if (
                    items.some((item) => {
                        const existencia = existencias.get(item.producto_id);
                        return (
                            existencia === undefined ||
                            milunidades(existencia) < milunidades(item.cantidad)
                        );
                    })
                ) {
                    return { estado: 'stock_insuficiente' };
                }

                const pedidoResultado = await cliente.query<PedidoCreadoRow>(
                    `INSERT INTO pedidos (cooperativa_id, cliente_id)
                     VALUES ($1, $2)
                     RETURNING id`,
                    [cooperativaId, clienteId],
                );
                const pedidoIdTexto = pedidoResultado.rows[0]?.id;
                if (!pedidoIdTexto) {
                    throw new Error('PostgreSQL no devolvió el pedido creado');
                }
                const pedidoId = convertirNumeroSeguro(pedidoIdTexto, 'pedidos.id');

                for (const item of items) {
                    const producto = productosPorId.get(item.producto_id);
                    if (!producto) {
                        throw new Error(`No se encontró el producto ${item.producto_id} bloqueado`);
                    }

                    await cliente.query(
                        `INSERT INTO detalle_pedido
                            (cooperativa_id, pedido_id, producto_id, nombre_producto,
                             cantidad, precio_unitario)
                         VALUES ($1, $2, $3, $4, $5, $6)`,
                        [
                            cooperativaId,
                            pedidoId,
                            item.producto_id,
                            producto.nombre,
                            item.cantidad,
                            convertirNumeroDecimal(producto.precio),
                        ],
                    );
                    const actualizacion = await cliente.query(
                        `UPDATE existencias
                         SET cantidad = cantidad - $3
                         WHERE cooperativa_id = $1 AND producto_id = $2
                           AND cantidad >= $3`,
                        [cooperativaId, item.producto_id, item.cantidad],
                    );
                    if ((actualizacion.rowCount ?? 0) !== 1) {
                        throw new Error(
                            `No se pudo descontar el stock del producto ${item.producto_id}`,
                        );
                    }
                    await cliente.query(
                        `INSERT INTO movimientos_stock
                            (cooperativa_id, producto_id, pedido_id, tipo, variacion)
                         VALUES ($1, $2, $3, 'pedido', $4)`,
                        [cooperativaId, item.producto_id, pedidoId, -item.cantidad],
                    );
                }

                const pedido = await consultarPedido(
                    cliente,
                    `p.id = $1 AND p.cliente_id = $2`,
                    [pedidoId, clienteId],
                );
                if (!pedido) {
                    throw new Error('No se pudo recuperar el pedido confirmado');
                }
                return { estado: 'creado', pedido: pedido.detalle };
            });
        },

        async cancelar(pedidoId, clienteId): Promise<ResultadoCancelarPedido> {
            return ejecutarTransaccion(pool, async (cliente) => {
                const resultado = await cliente.query<PedidoHeaderRow>(
                    `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre,
                            p.cliente_id, p.estado, p.creado_en
                     FROM pedidos p
                     JOIN cooperativas c ON c.id = p.cooperativa_id
                     WHERE p.id = $1 AND p.cliente_id = $2
                     FOR UPDATE OF p`,
                    [pedidoId, clienteId],
                );
                const pedido = resultado.rows[0];
                if (!pedido) {
                    return { estado: 'no_encontrado' };
                }
                if (pedido.estado !== 'recibido') {
                    return { estado: 'no_cancelable' };
                }

                const cooperativaId = convertirNumeroSeguro(
                    pedido.cooperativa_id,
                    'pedidos.cooperativa_id',
                );
                const detalles = await cliente.query<DetallePedidoRow>(
                    CONSULTA_DETALLE_PEDIDO,
                    [cooperativaId, pedidoId],
                );
                if (detalles.rows.length === 0) {
                    throw new Error(`El pedido ${pedidoId} no tiene detalles para cancelar`);
                }

                const productoIds = detalles.rows.map((detalle) =>
                    convertirNumeroSeguro(detalle.producto_id, 'detalle_pedido.producto_id'),
                );
                const existencias = await cliente.query<ExistenciaRow>(
                    `SELECT producto_id, cantidad::text AS cantidad
                     FROM existencias
                     WHERE cooperativa_id = $1 AND producto_id = ANY($2::bigint[])
                     ORDER BY producto_id
                     FOR UPDATE`,
                    [cooperativaId, productoIds],
                );
                if (existencias.rows.length !== detalles.rows.length) {
                    throw new Error(`Falta stock asociado al pedido ${pedidoId}`);
                }

                for (const detalle of detalles.rows) {
                    const productoId = convertirNumeroSeguro(
                        detalle.producto_id,
                        'detalle_pedido.producto_id',
                    );
                    const cantidad = convertirNumeroDecimal(detalle.cantidad);
                    await cliente.query(
                        `UPDATE existencias
                         SET cantidad = cantidad + $3
                         WHERE cooperativa_id = $1 AND producto_id = $2`,
                        [cooperativaId, productoId, cantidad],
                    );
                    await cliente.query(
                        `INSERT INTO movimientos_stock
                            (cooperativa_id, producto_id, pedido_id, tipo, variacion)
                         VALUES ($1, $2, $3, 'cancelacion_pedido', $4)`,
                        [cooperativaId, productoId, pedidoId, cantidad],
                    );
                }

                await cliente.query(
                    `UPDATE pedidos
                     SET estado = 'cancelado', actualizado_en = now()
                     WHERE id = $1 AND cooperativa_id = $2`,
                    [pedidoId, cooperativaId],
                );
                const actualizado = await consultarPedido(
                    cliente,
                    `p.id = $1 AND p.cliente_id = $2`,
                    [pedidoId, clienteId],
                );
                if (!actualizado) {
                    throw new Error('No se pudo recuperar el pedido cancelado');
                }
                return { estado: 'cancelado', pedido: actualizado.detalle };
            });
        },

        async cambiarEstado(
            pedidoId,
            cooperativaId,
            estado,
        ): Promise<ResultadoActualizarPedido> {
            return ejecutarTransaccion(pool, async (cliente) => {
                const resultado = await cliente.query<{ estado: string }>(
                    `SELECT estado
                     FROM pedidos
                     WHERE id = $1 AND cooperativa_id = $2
                     FOR UPDATE`,
                    [pedidoId, cooperativaId],
                );
                const actual = resultado.rows[0]?.estado;
                if (!actual) {
                    return { estado: 'no_encontrado' };
                }
                if (!transicionPermitida(actual, estado)) {
                    return { estado: 'transicion_invalida' };
                }

                await cliente.query(
                    `UPDATE pedidos
                     SET estado = $3, actualizado_en = now()
                     WHERE id = $1 AND cooperativa_id = $2`,
                    [pedidoId, cooperativaId, estado],
                );
                const pedido = await consultarPedido(
                    cliente,
                    `p.id = $1 AND p.cooperativa_id = $2`,
                    [pedidoId, cooperativaId],
                    true,
                );
                if (!pedido?.detalleCooperativa) {
                    throw new Error('No se pudo recuperar el pedido actualizado');
                }
                return {
                    estado: 'actualizado',
                    pedido: pedido.detalleCooperativa,
                };
            });
        },
    };
}

async function consultarPedido(
    executor: Pool | PoolClient,
    filtro: string,
    parametros: number[],
    incluirCliente = false,
): Promise<
    | {
          detalle: PedidoDetalle;
          detalleCooperativa?: PedidoDetalleCooperativa;
      }
    | undefined
> {
    const columnaCliente = incluirCliente ? ', u.nombre AS cliente_nombre' : '';
    const joinCliente = incluirCliente
        ? 'JOIN clientes cl ON cl.id = p.cliente_id JOIN usuarios u ON u.id = cl.usuario_id'
        : '';
    const resultado = await executor.query<PedidoHeaderRow>(
        `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre,
                p.cliente_id, p.estado, p.creado_en
                ${columnaCliente}
         FROM pedidos p
         JOIN cooperativas c ON c.id = p.cooperativa_id
         ${joinCliente}
         WHERE ${filtro}`,
        parametros,
    );
    const fila = resultado.rows[0];
    if (!fila) {
        return undefined;
    }

    const cooperativaId = convertirNumeroSeguro(
        fila.cooperativa_id,
        'pedidos.cooperativa_id',
    );
    const pedidoId = convertirNumeroSeguro(fila.id, 'pedidos.id');
    const detalles = await executor.query<DetallePedidoRow>(
        CONSULTA_DETALLE_PEDIDO,
        [cooperativaId, pedidoId],
    );
    if (detalles.rows.length === 0) {
        throw new Error(`El pedido ${pedidoId} no tiene detalles`);
    }

    const items = detalles.rows.map((detalle) => ({
        producto_id: convertirNumeroSeguro(
            detalle.producto_id,
            'detalle_pedido.producto_id',
        ),
        nombre_producto: detalle.nombre_producto,
        cantidad: convertirNumeroDecimal(detalle.cantidad),
        precio_unitario: convertirNumeroDecimal(detalle.precio_unitario),
        subtotal: convertirNumeroDecimal(detalle.subtotal),
    }));
    const detalle: PedidoDetalle = {
        id: pedidoId,
        cooperativa_id: cooperativaId,
        cooperativa_nombre: fila.cooperativa_nombre,
        estado: leerEstadoPedido(fila.estado),
        creado_en: fechaIso(fila.creado_en),
        total: redondearMoneda(items.reduce((total, item) => total + item.subtotal, 0)),
        items,
    };

    if (!incluirCliente) {
        return { detalle };
    }
    if (!fila.cliente_nombre) {
        throw new Error(`No se encontró el comprador del pedido ${pedidoId}`);
    }

    return {
        detalle,
        detalleCooperativa: {
            ...detalle,
            cliente_nombre: fila.cliente_nombre,
        },
    };
}

function mapearCatalogo(fila: ProductoCatalogoRow): ProductoCatalogo {
    return {
        id: convertirNumeroSeguro(fila.id, 'productos.id'),
        cooperativa_id: convertirNumeroSeguro(
            fila.cooperativa_id,
            'productos.cooperativa_id',
        ),
        cooperativa_nombre: fila.cooperativa_nombre,
        sku: fila.sku,
        nombre: fila.nombre,
        descripcion: fila.descripcion,
        precio: convertirNumeroDecimal(fila.precio),
        stock_disponible: convertirNumeroDecimal(fila.stock_disponible),
    };
}

function mapearResumenComprador(fila: PedidoHeaderRow): PedidoResumen {
    return {
        id: convertirNumeroSeguro(fila.id, 'pedidos.id'),
        cooperativa_id: convertirNumeroSeguro(
            fila.cooperativa_id,
            'pedidos.cooperativa_id',
        ),
        cooperativa_nombre: fila.cooperativa_nombre,
        estado: leerEstadoPedido(fila.estado),
        creado_en: fechaIso(fila.creado_en),
        total: convertirNumeroDecimal(fila.total ?? '0'),
    };
}

function mapearResumenCooperativa(fila: PedidoHeaderRow): PedidoResumenCooperativa {
    if (!fila.cliente_nombre) {
        throw new Error(`No se encontró el comprador del pedido ${fila.id}`);
    }
    return {
        ...mapearResumenComprador(fila),
        cliente_nombre: fila.cliente_nombre,
    };
}

function leerEstadoPedido(estado: string): EstadoPedido {
    if (
        estado === 'recibido' ||
        estado === 'preparado' ||
        estado === 'entregado' ||
        estado === 'cancelado'
    ) {
        return estado;
    }
    throw new Error(`Estado de pedido desconocido: ${estado}`);
}

function transicionPermitida(
    actual: string,
    siguiente: 'preparado' | 'entregado',
): boolean {
    return (
        (actual === 'recibido' && siguiente === 'preparado') ||
        (actual === 'preparado' && siguiente === 'entregado')
    );
}

function fechaIso(valor: Date | string): string {
    return valor instanceof Date ? valor.toISOString() : new Date(valor).toISOString();
}

function milunidades(cantidad: number): number {
    return Math.round(cantidad * 1000);
}

function redondearMoneda(valor: number): number {
    return Math.round((valor + Number.EPSILON) * 100) / 100;
}
