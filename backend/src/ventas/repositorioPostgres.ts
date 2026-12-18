import type { Pool } from 'pg';
import {
    convertirNumeroDecimal,
    convertirNumeroSeguro,
    ejecutarTransaccion,
} from '../database/postgres';
import type {
    EstadisticasVentas,
    FuenteEstadisticas,
    PeriodoEstadisticasVentas,
    ProductoMesEstadistica,
    RepositorioVentas,
    ResumenMesProductos,
    VentaPorMes,
    VentaPorProducto,
} from './repositorio';
import { mesesDelPeriodo, ZONA_HORARIA_VENTAS } from './repositorio';

const FILTRO_FECHA_VENTA = `v.fecha >= ($2::date::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')
                     AND v.fecha < (($3::date + 1)::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')`;

const FILTRO_FECHA_PEDIDO = `p.creado_en >= ($2::date::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')
                     AND p.creado_en < (($3::date + 1)::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')`;

interface TotalesRow {
    ingresos: string;
    cantidad_ventas: string;
    unidades_vendidas: string;
}

interface VentaPorMesRow {
    mes: string;
    ingresos: string;
    unidades_vendidas: string;
}

interface VentaPorProductoRow {
    producto_id: string;
    nombre: string;
    ingresos: string;
    unidades_vendidas: string;
}

interface ProductoMesRow extends VentaPorProductoRow {
    mes: string;
}

export function crearRepositorioVentasPostgres(pool: Pool): RepositorioVentas {
    return {
        async obtenerEstadisticas(
            cooperativaId: number,
            periodo: PeriodoEstadisticasVentas,
        ): Promise<EstadisticasVentas | undefined> {
            return ejecutarTransaccion(pool, async (cliente) => {
                await cliente.query(
                    'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY',
                );

                if (periodo.productoId !== undefined) {
                    const producto = await cliente.query<{ id: string }>(
                        `SELECT id
                         FROM productos
                         WHERE cooperativa_id = $1 AND id = $2`,
                        [cooperativaId, periodo.productoId],
                    );
                    if (!producto.rows[0]) {
                        return undefined;
                    }
                }

                const fuente: FuenteEstadisticas = periodo.fuente ?? 'ventas';
                const cteComprobantes = construirCteComprobantes(fuente);
                const cteLineas = construirCteLineas(fuente);
                const valoresPeriodo = [cooperativaId, periodo.desde, periodo.hasta];
                const ordenProductos =
                    periodo.ordenProducto === 'unidades'
                        ? 'SUM(l.cantidad) DESC, SUM(l.subtotal) DESC'
                        : 'SUM(l.subtotal) DESC, SUM(l.cantidad) DESC';

                const totalesResultado = await cliente.query<TotalesRow>(
                    `WITH ${cteComprobantes}, ${cteLineas}
                     SELECT COALESCE((SELECT SUM(subtotal) FROM lineas), 0)::text AS ingresos,
                            (SELECT COUNT(*) FROM comprobantes)::text AS cantidad_ventas,
                            COALESCE((SELECT SUM(cantidad) FROM lineas), 0)::text AS unidades_vendidas`,
                    valoresPeriodo,
                );
                const mesesResultado = await cliente.query<VentaPorMesRow>(
                    `WITH ${cteLineas}
                     SELECT to_char(
                                date_trunc(
                                    'month',
                                    l.fecha AT TIME ZONE '${ZONA_HORARIA_VENTAS}'
                                ),
                                'YYYY-MM'
                            ) AS mes,
                            SUM(l.subtotal)::text AS ingresos,
                            SUM(l.cantidad)::text AS unidades_vendidas
                     FROM lineas l
                     GROUP BY mes
                     ORDER BY mes`,
                    valoresPeriodo,
                );
                const productosResultado = await cliente.query<VentaPorProductoRow>(
                    `WITH ${cteLineas}
                     SELECT l.producto_id::text AS producto_id,
                            COALESCE(p.nombre, MAX(l.nombre_fallback)) AS nombre,
                            SUM(l.subtotal)::text AS ingresos,
                            SUM(l.cantidad)::text AS unidades_vendidas
                     FROM lineas l
                     LEFT JOIN productos p
                       ON p.cooperativa_id = $1
                      AND p.id = l.producto_id
                     GROUP BY l.producto_id, p.nombre
                     ORDER BY ${ordenProductos},
                              l.producto_id
                     LIMIT 10`,
                    valoresPeriodo,
                );
                const productosMesResultado = await cliente.query<ProductoMesRow>(
                    `WITH ${cteLineas}
                     SELECT to_char(
                                date_trunc(
                                    'month',
                                    l.fecha AT TIME ZONE '${ZONA_HORARIA_VENTAS}'
                                ),
                                'YYYY-MM'
                            ) AS mes,
                            l.producto_id::text AS producto_id,
                            COALESCE(p.nombre, MAX(l.nombre_fallback)) AS nombre,
                            SUM(l.subtotal)::text AS ingresos,
                            SUM(l.cantidad)::text AS unidades_vendidas
                     FROM lineas l
                     LEFT JOIN productos p
                       ON p.cooperativa_id = $1
                      AND p.id = l.producto_id
                     GROUP BY mes, l.producto_id, p.nombre
                     ORDER BY mes,
                              ${ordenProductos},
                              l.producto_id`,
                    valoresPeriodo,
                );
                const totales = totalesResultado.rows[0];
                if (!totales) {
                    throw new Error('PostgreSQL no devolvió los totales de ventas');
                }

                const ingresos = convertirNumeroDecimal(totales.ingresos);
                const cantidadVentas = convertirNumeroSeguro(
                    totales.cantidad_ventas,
                    'cantidad_ventas',
                );
                const unidadesVendidas = convertirNumeroDecimal(
                    totales.unidades_vendidas,
                );
                const porMes = completarSerie(
                    mesesDelPeriodo(periodo.desde, periodo.hasta),
                    mesesResultado.rows,
                );
                const porProducto = productosResultado.rows.map(
                    (fila): VentaPorProducto => {
                        const prodIngresos = convertirNumeroDecimal(fila.ingresos);
                        const prodUnidades = convertirNumeroDecimal(
                            fila.unidades_vendidas,
                        );
                        return {
                            producto_id: convertirNumeroSeguro(
                                fila.producto_id,
                                'producto_id',
                            ),
                            nombre: fila.nombre,
                            ingresos: prodIngresos,
                            unidades_vendidas: prodUnidades,
                            precio_promedio:
                                prodUnidades === 0
                                    ? 0
                                    : redondear(prodIngresos / prodUnidades, 2),
                            participacion:
                                ingresos === 0
                                    ? 0
                                    : redondear(prodIngresos / ingresos, 4),
                            participacion_unidades:
                                unidadesVendidas === 0
                                    ? 0
                                    : redondear(prodUnidades / unidadesVendidas, 4),
                        };
                    },
                );
                const productosPorMes = construirProductosPorMes(
                    porMes,
                    productosMesResultado.rows,
                );
                let productoSeleccionadoPorMes: VentaPorMes[] | null = null;

                if (periodo.productoId !== undefined) {
                    const ventasProducto = await cliente.query<VentaPorMesRow>(
                        `WITH ${cteLineas}
                         SELECT to_char(
                                    date_trunc(
                                        'month',
                                        l.fecha AT TIME ZONE '${ZONA_HORARIA_VENTAS}'
                                    ),
                                    'YYYY-MM'
                                ) AS mes,
                                SUM(l.subtotal)::text AS ingresos,
                                SUM(l.cantidad)::text AS unidades_vendidas
                         FROM lineas l
                         WHERE l.producto_id = $4
                         GROUP BY mes
                         ORDER BY mes`,
                        [...valoresPeriodo, periodo.productoId],
                    );
                    productoSeleccionadoPorMes = completarSerie(
                        mesesDelPeriodo(periodo.desde, periodo.hasta),
                        ventasProducto.rows,
                    );
                }

                return {
                    fuente,
                    periodo: { desde: periodo.desde, hasta: periodo.hasta },
                    totales: {
                        ingresos,
                        cantidad_ventas: cantidadVentas,
                        unidades_vendidas: unidadesVendidas,
                        ticket_promedio:
                            cantidadVentas === 0
                                ? 0
                                : redondear(ingresos / cantidadVentas, 2),
                    },
                    por_mes: porMes,
                    por_producto: porProducto,
                    productos_por_mes: productosPorMes,
                    producto_seleccionado_por_mes: productoSeleccionadoPorMes,
                };
            });
        },
    };
}

function construirCteComprobantes(fuente: FuenteEstadisticas): string {
    const partes: string[] = [];
    if (fuente === 'ventas' || fuente === 'ambas') {
        partes.push(
            `SELECT v.id
             FROM ventas v
             WHERE v.cooperativa_id = $1
               AND v.estado = 'confirmada'
               AND ${FILTRO_FECHA_VENTA}`,
        );
    }
    if (fuente === 'pedidos' || fuente === 'ambas') {
        partes.push(
            `SELECT p.id
             FROM pedidos p
             WHERE p.cooperativa_id = $1
               AND p.estado <> 'cancelado'
               AND ${FILTRO_FECHA_PEDIDO}`,
        );
    }
    return `comprobantes AS (${partes.join(' UNION ALL ')})`;
}

function construirCteLineas(fuente: FuenteEstadisticas): string {
    const partes: string[] = [];
    if (fuente === 'ventas' || fuente === 'ambas') {
        partes.push(
            `SELECT v.fecha AS fecha,
                    d.producto_id,
                    d.cantidad,
                    d.subtotal,
                    NULL::text AS nombre_fallback
             FROM ventas v
             JOIN detalle_venta d
               ON d.cooperativa_id = v.cooperativa_id
              AND d.venta_id = v.id
             WHERE v.cooperativa_id = $1
               AND v.estado = 'confirmada'
               AND ${FILTRO_FECHA_VENTA}`,
        );
    }
    if (fuente === 'pedidos' || fuente === 'ambas') {
        partes.push(
            `SELECT p.creado_en AS fecha,
                    d.producto_id,
                    d.cantidad,
                    d.subtotal,
                    d.nombre_producto AS nombre_fallback
             FROM pedidos p
             JOIN detalle_pedido d
               ON d.cooperativa_id = p.cooperativa_id
              AND d.pedido_id = p.id
             WHERE p.cooperativa_id = $1
               AND p.estado <> 'cancelado'
               AND ${FILTRO_FECHA_PEDIDO}`,
        );
    }
    return `lineas AS (${partes.join(' UNION ALL ')})`;
}

function construirProductosPorMes(
    porMes: readonly VentaPorMes[],
    filas: readonly ProductoMesRow[],
): ResumenMesProductos[] {
    const porMesMapa = new Map<string, ProductoMesRow[]>();
    for (const fila of filas) {
        const lista = porMesMapa.get(fila.mes);
        if (lista) {
            lista.push(fila);
        } else {
            porMesMapa.set(fila.mes, [fila]);
        }
    }

    return porMes.map((mesResumen) => {
        const filasMes = porMesMapa.get(mesResumen.mes) ?? [];
        const productos: ProductoMesEstadistica[] = filasMes.map((fila) => {
            const ingresos = convertirNumeroDecimal(fila.ingresos);
            const unidades = convertirNumeroDecimal(fila.unidades_vendidas);
            return {
                producto_id: convertirNumeroSeguro(fila.producto_id, 'producto_id'),
                nombre: fila.nombre,
                unidades_vendidas: unidades,
                ingresos,
                precio_promedio:
                    unidades === 0 ? 0 : redondear(ingresos / unidades, 2),
                participacion_ingresos:
                    mesResumen.ingresos === 0
                        ? 0
                        : redondear(ingresos / mesResumen.ingresos, 4),
                participacion_unidades:
                    mesResumen.unidades_vendidas === 0
                        ? 0
                        : redondear(unidades / mesResumen.unidades_vendidas, 4),
            };
        });

        return {
            mes: mesResumen.mes,
            ingresos: mesResumen.ingresos,
            unidades_vendidas: mesResumen.unidades_vendidas,
            productos,
        };
    });
}

function completarSerie(
    meses: readonly string[],
    filas: readonly VentaPorMesRow[],
): VentaPorMes[] {
    const porMes = new Map(
        filas.map((fila) => [
            fila.mes,
            {
                ingresos: convertirNumeroDecimal(fila.ingresos),
                unidades_vendidas: convertirNumeroDecimal(fila.unidades_vendidas),
            },
        ]),
    );

    return meses.map((mes) => ({
        mes,
        ingresos: porMes.get(mes)?.ingresos ?? 0,
        unidades_vendidas: porMes.get(mes)?.unidades_vendidas ?? 0,
    }));
}

function redondear(valor: number, decimales: number): number {
    const factor = 10 ** decimales;
    return Math.round((valor + Number.EPSILON) * factor) / factor;
}
