import type { Pool } from 'pg';
import {
    convertirNumeroDecimal,
    convertirNumeroSeguro,
    ejecutarTransaccion,
} from '../database/postgres';
import type {
    EstadisticasVentas,
    PeriodoEstadisticasVentas,
    RepositorioVentas,
    VentaPorMes,
    VentaPorProducto,
} from './repositorio';
import { mesesDelPeriodo, ZONA_HORARIA_VENTAS } from './repositorio';

const FILTRO_FECHA = `v.fecha >= ($2::date::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')
                     AND v.fecha < (($3::date + 1)::timestamp AT TIME ZONE '${ZONA_HORARIA_VENTAS}')`;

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

                const valoresPeriodo = [cooperativaId, periodo.desde, periodo.hasta];
                const ordenProductos =
                    periodo.ordenProducto === 'unidades'
                        ? 'SUM(d.cantidad) DESC, SUM(d.subtotal) DESC'
                        : 'SUM(d.subtotal) DESC, SUM(d.cantidad) DESC';
                const totalesResultado = await cliente.query<TotalesRow>(
                    `SELECT COALESCE(SUM(d.subtotal), 0)::text AS ingresos,
                            COUNT(DISTINCT v.id)::text AS cantidad_ventas,
                            COALESCE(SUM(d.cantidad), 0)::text AS unidades_vendidas
                     FROM ventas v
                     LEFT JOIN detalle_venta d
                       ON d.cooperativa_id = v.cooperativa_id
                      AND d.venta_id = v.id
                     WHERE v.cooperativa_id = $1
                       AND v.estado = 'confirmada'
                       AND ${FILTRO_FECHA}`,
                    valoresPeriodo,
                );
                const mesesResultado = await cliente.query<VentaPorMesRow>(
                    `SELECT to_char(
                                date_trunc(
                                    'month',
                                    v.fecha AT TIME ZONE '${ZONA_HORARIA_VENTAS}'
                                ),
                                'YYYY-MM'
                            ) AS mes,
                            SUM(d.subtotal)::text AS ingresos,
                            SUM(d.cantidad)::text AS unidades_vendidas
                     FROM ventas v
                     JOIN detalle_venta d
                       ON d.cooperativa_id = v.cooperativa_id
                      AND d.venta_id = v.id
                     WHERE v.cooperativa_id = $1
                       AND v.estado = 'confirmada'
                       AND ${FILTRO_FECHA}
                     GROUP BY mes
                     ORDER BY mes`,
                    valoresPeriodo,
                );
                const productosResultado = await cliente.query<VentaPorProductoRow>(
                    `SELECT d.producto_id::text AS producto_id,
                            p.nombre,
                            SUM(d.subtotal)::text AS ingresos,
                            SUM(d.cantidad)::text AS unidades_vendidas
                     FROM ventas v
                     JOIN detalle_venta d
                       ON d.cooperativa_id = v.cooperativa_id
                      AND d.venta_id = v.id
                     JOIN productos p
                       ON p.cooperativa_id = d.cooperativa_id
                      AND p.id = d.producto_id
                     WHERE v.cooperativa_id = $1
                       AND v.estado = 'confirmada'
                       AND ${FILTRO_FECHA}
                     GROUP BY d.producto_id, p.nombre
                     ORDER BY ${ordenProductos},
                              d.producto_id
                     LIMIT 10`,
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
                    (fila): VentaPorProducto => ({
                        producto_id: convertirNumeroSeguro(
                            fila.producto_id,
                            'detalle_venta.producto_id',
                        ),
                        nombre: fila.nombre,
                        ingresos: convertirNumeroDecimal(fila.ingresos),
                        unidades_vendidas: convertirNumeroDecimal(
                            fila.unidades_vendidas,
                        ),
                        participacion:
                            ingresos === 0
                                ? 0
                                : redondear(
                                      convertirNumeroDecimal(fila.ingresos) / ingresos,
                                      4,
                                  ),
                    }),
                );
                let productoSeleccionadoPorMes: VentaPorMes[] | null = null;

                if (periodo.productoId !== undefined) {
                    const ventasProducto = await cliente.query<VentaPorMesRow>(
                        `SELECT to_char(
                                    date_trunc(
                                        'month',
                                        v.fecha AT TIME ZONE '${ZONA_HORARIA_VENTAS}'
                                    ),
                                    'YYYY-MM'
                                ) AS mes,
                                SUM(d.subtotal)::text AS ingresos,
                                SUM(d.cantidad)::text AS unidades_vendidas
                         FROM ventas v
                         JOIN detalle_venta d
                           ON d.cooperativa_id = v.cooperativa_id
                          AND d.venta_id = v.id
                         WHERE v.cooperativa_id = $1
                           AND v.estado = 'confirmada'
                           AND ${FILTRO_FECHA}
                           AND d.producto_id = $4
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
                    producto_seleccionado_por_mes: productoSeleccionadoPorMes,
                };
            });
        },
    };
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
