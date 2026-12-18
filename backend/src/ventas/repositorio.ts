import type { DatosAplicacion } from '../database/modelos';
import type { RepositorioDatos } from '../database/repositorioDatos';

export const ZONA_HORARIA_VENTAS = 'America/Argentina/Buenos_Aires';

const FORMATEADOR_FECHA_LOCAL = new Intl.DateTimeFormat('en', {
    timeZone: ZONA_HORARIA_VENTAS,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

export type FuenteEstadisticas = 'ventas' | 'pedidos' | 'ambas';

export interface PeriodoEstadisticasVentas {
    desde: string;
    hasta: string;
    fuente?: FuenteEstadisticas;
    productoId?: number;
    ordenProducto: 'ingresos' | 'unidades';
}

export interface VentaPorMes {
    mes: string;
    ingresos: number;
    unidades_vendidas: number;
}

export interface VentaPorProducto {
    producto_id: number;
    nombre: string;
    unidades_vendidas: number;
    ingresos: number;
    precio_promedio: number;
    participacion: number;
    participacion_unidades: number;
}

export interface ProductoMesEstadistica {
    producto_id: number;
    nombre: string;
    unidades_vendidas: number;
    ingresos: number;
    precio_promedio: number;
    participacion_ingresos: number;
    participacion_unidades: number;
}

export interface ResumenMesProductos {
    mes: string;
    ingresos: number;
    unidades_vendidas: number;
    productos: ProductoMesEstadistica[];
}

export interface EstadisticasVentas {
    fuente: FuenteEstadisticas;
    periodo: {
        desde: string;
        hasta: string;
    };
    totales: {
        ingresos: number;
        cantidad_ventas: number;
        unidades_vendidas: number;
        ticket_promedio: number;
    };
    por_mes: VentaPorMes[];
    por_producto: VentaPorProducto[];
    productos_por_mes: ResumenMesProductos[];
    producto_seleccionado_por_mes: VentaPorMes[] | null;
}

export interface RepositorioVentas {
    obtenerEstadisticas(
        cooperativaId: number,
        periodo: PeriodoEstadisticasVentas,
    ): Promise<EstadisticasVentas | undefined>;
}

export function crearRepositorioVentas(repositorioDatos: RepositorioDatos) {
    return {
        async obtenerEstadisticas(
            cooperativaId: number,
            periodo: PeriodoEstadisticasVentas,
        ): Promise<EstadisticasVentas | undefined> {
            const datos = repositorioDatos.obtener();
            if (
                periodo.productoId !== undefined &&
                !datos.productos.some(
                    (producto) =>
                        producto.id === periodo.productoId &&
                        producto.cooperativa_id === cooperativaId,
                )
            ) {
                return undefined;
            }

            const fuente: FuenteEstadisticas = periodo.fuente ?? 'ventas';
            const lineas = recolectarLineasOperacion(datos, cooperativaId, periodo, fuente);

            const detallePorProducto = new Map<
                number,
                {
                    unidadesMillesimas: number;
                    ingresosCentavos: number;
                    nombre: string;
                }
            >();
            const detallePorMesProducto = new Map<
                string,
                Map<
                    number,
                    {
                        unidadesMillesimas: number;
                        ingresosCentavos: number;
                        nombre: string;
                    }
                >
            >();
            const ingresosPorMes = new Map<
                string,
                { ingresosCentavos: number; unidadesMillesimas: number }
            >();
            const ingresosProductoPorMes = new Map<
                string,
                { ingresosCentavos: number; unidadesMillesimas: number }
            >();
            let ingresosCentavos = 0;
            let unidadesMillesimas = 0;

            for (const linea of lineas.lineas) {
                ingresosCentavos += linea.subtotalCentavos;
                unidadesMillesimas += linea.cantidadMillesimas;
                acumularPorMes(
                    ingresosPorMes,
                    linea.mes,
                    linea.subtotalCentavos,
                    linea.cantidadMillesimas,
                );

                acumularProducto(detallePorProducto, linea);

                let mapaMes = detallePorMesProducto.get(linea.mes);
                if (!mapaMes) {
                    mapaMes = new Map();
                    detallePorMesProducto.set(linea.mes, mapaMes);
                }
                acumularProducto(mapaMes, linea);

                if (periodo.productoId === linea.productoId) {
                    acumularPorMes(
                        ingresosProductoPorMes,
                        linea.mes,
                        linea.subtotalCentavos,
                        linea.cantidadMillesimas,
                    );
                }
            }

            const cantidadVentas = lineas.cantidadComprobantes;
            const ingresos = ingresosCentavos / 100;
            const meses = mesesDelPeriodo(periodo.desde, periodo.hasta);
            const porMes = completarMeses(meses, ingresosPorMes);
            const productos = ordenarProductos(
                [...detallePorProducto.entries()].map(([productoId, resumen]) =>
                    construirResumenProducto(
                        productoId,
                        resumen,
                        ingresosCentavos,
                        unidadesMillesimas,
                    ),
                ),
                periodo.ordenProducto,
            )
                .slice(0, 10)
                .map((item) => ({
                    producto_id: item.producto_id,
                    nombre: item.nombre,
                    unidades_vendidas: item.unidades_vendidas,
                    ingresos: item.ingresos,
                    precio_promedio: item.precio_promedio,
                    participacion: item.participacion_ingresos,
                    participacion_unidades: item.participacion_unidades,
                }));

            const productosPorMes: ResumenMesProductos[] = porMes.map((resumenMes) => {
                const mapaMes = detallePorMesProducto.get(resumenMes.mes);
                if (!mapaMes) {
                    return {
                        mes: resumenMes.mes,
                        ingresos: resumenMes.ingresos,
                        unidades_vendidas: resumenMes.unidades_vendidas,
                        productos: [],
                    };
                }

                const mesCentavos = Math.round(resumenMes.ingresos * 100);
                const mesMillesimas = Math.round(resumenMes.unidades_vendidas * 1000);
                const listaProductos = ordenarProductos(
                    [...mapaMes.entries()].map(([productoId, resumen]) =>
                        construirResumenProducto(
                            productoId,
                            resumen,
                            mesCentavos,
                            mesMillesimas,
                        ),
                    ),
                    periodo.ordenProducto,
                );

                return {
                    mes: resumenMes.mes,
                    ingresos: resumenMes.ingresos,
                    unidades_vendidas: resumenMes.unidades_vendidas,
                    productos: listaProductos,
                };
            });

            return {
                fuente,
                periodo: { desde: periodo.desde, hasta: periodo.hasta },
                totales: {
                    ingresos,
                    cantidad_ventas: cantidadVentas,
                    unidades_vendidas: unidadesMillesimas / 1000,
                    ticket_promedio:
                        cantidadVentas === 0
                            ? 0
                            : redondear(ingresos / cantidadVentas, 2),
                },
                por_mes: porMes,
                por_producto: productos,
                productos_por_mes: productosPorMes,
                producto_seleccionado_por_mes:
                    periodo.productoId === undefined
                        ? null
                        : completarMeses(meses, ingresosProductoPorMes),
            };
        },
    } satisfies RepositorioVentas;
}

export function mesesDelPeriodo(desde: string, hasta: string): string[] {
    const [anioInicial, mesInicial] = desde.split('-').map(Number);
    const [anioFinal, mesFinal] = hasta.split('-').map(Number);
    const inicio = anioInicial * 12 + mesInicial - 1;
    const fin = anioFinal * 12 + mesFinal - 1;
    const meses: string[] = [];

    for (let mes = inicio; mes <= fin; mes += 1) {
        const anio = Math.floor(mes / 12);
        const numeroMes = (mes % 12) + 1;
        meses.push(`${anio.toString().padStart(4, '0')}-${numeroMes.toString().padStart(2, '0')}`);
    }

    return meses;
}

function completarMeses(
    meses: readonly string[],
    acumulados: ReadonlyMap<string, { ingresosCentavos: number; unidadesMillesimas: number }>,
): VentaPorMes[] {
    return meses.map((mes) => {
        const acumulado = acumulados.get(mes);
        return {
            mes,
            ingresos: (acumulado?.ingresosCentavos ?? 0) / 100,
            unidades_vendidas: (acumulado?.unidadesMillesimas ?? 0) / 1000,
        };
    });
}

function acumularPorMes(
    acumulados: Map<string, { ingresosCentavos: number; unidadesMillesimas: number }>,
    mes: string,
    ingresosCentavos: number,
    unidadesMillesimas: number,
): void {
    const acumulado = acumulados.get(mes) ?? {
        ingresosCentavos: 0,
        unidadesMillesimas: 0,
    };
    acumulado.ingresosCentavos += ingresosCentavos;
    acumulado.unidadesMillesimas += unidadesMillesimas;
    acumulados.set(mes, acumulado);
}

function fechaEnPeriodo(fecha: string, desde: string, hasta: string): boolean {
    const fechaLocal = fechaEnZonaHoraria(fecha);
    return fechaLocal >= desde && fechaLocal <= hasta;
}

function mesEnZonaHoraria(fecha: string): string {
    return fechaEnZonaHoraria(fecha).slice(0, 7);
}

function fechaEnZonaHoraria(fecha: string): string {
    const fechaValida = new Date(fecha);
    if (!Number.isFinite(fechaValida.getTime())) {
        throw new Error(`Fecha de venta inválida: ${fecha}`);
    }

    const partes = FORMATEADOR_FECHA_LOCAL.formatToParts(fechaValida);
    let anio = '';
    let mes = '';
    let dia = '';

    for (const parte of partes) {
        if (parte.type === 'year') {
            anio = parte.value;
        } else if (parte.type === 'month') {
            mes = parte.value;
        } else if (parte.type === 'day') {
            dia = parte.value;
        }
    }

    if (!anio || !mes || !dia) {
        throw new Error(`No se pudo interpretar la fecha de venta: ${fecha}`);
    }

    return `${anio}-${mes}-${dia}`;
}

interface LineaNormalizada {
    productoId: number;
    nombre: string;
    mes: string;
    subtotalCentavos: number;
    cantidadMillesimas: number;
}

function recolectarLineasOperacion(
    datos: DatosAplicacion,
    cooperativaId: number,
    periodo: PeriodoEstadisticasVentas,
    fuente: FuenteEstadisticas,
): { cantidadComprobantes: number; lineas: LineaNormalizada[] } {
    const productosPorId = new Map(
        datos.productos
            .filter((item) => item.cooperativa_id === cooperativaId)
            .map((item) => [item.id, item]),
    );
    const lineas: LineaNormalizada[] = [];
    let cantidadComprobantes = 0;

    if (fuente === 'ventas' || fuente === 'ambas') {
        const ventas = (datos.ventas ?? []).filter(
            (venta) =>
                venta.cooperativa_id === cooperativaId &&
                venta.estado === 'confirmada' &&
                fechaEnPeriodo(venta.fecha, periodo.desde, periodo.hasta),
        );
        cantidadComprobantes += ventas.length;
        const ventasPorId = new Map(ventas.map((venta) => [venta.id, venta]));

        for (const detalle of datos.detalle_venta ?? []) {
            if (detalle.cooperativa_id !== cooperativaId) {
                continue;
            }
            const venta = ventasPorId.get(detalle.venta_id);
            if (!venta) {
                continue;
            }
            const producto = productosPorId.get(detalle.producto_id);
            if (!producto) {
                throw new Error(
                    `No existe el producto ${detalle.producto_id} de la venta ${detalle.venta_id}`,
                );
            }
            lineas.push({
                productoId: detalle.producto_id,
                nombre: producto.nombre,
                mes: mesEnZonaHoraria(venta.fecha),
                subtotalCentavos: Math.round(detalle.subtotal * 100),
                cantidadMillesimas: Math.round(detalle.cantidad * 1000),
            });
        }
    }

    if (fuente === 'pedidos' || fuente === 'ambas') {
        const pedidos = datos.pedidos.filter(
            (pedido) =>
                pedido.cooperativa_id === cooperativaId &&
                pedido.estado !== 'cancelado' &&
                fechaEnPeriodo(pedido.creado_en, periodo.desde, periodo.hasta),
        );
        cantidadComprobantes += pedidos.length;
        const pedidosPorId = new Map(pedidos.map((pedido) => [pedido.id, pedido]));

        for (const detalle of datos.detalle_pedido) {
            if (detalle.cooperativa_id !== cooperativaId) {
                continue;
            }
            const pedido = pedidosPorId.get(detalle.pedido_id);
            if (!pedido) {
                continue;
            }
            const producto = productosPorId.get(detalle.producto_id);
            lineas.push({
                productoId: detalle.producto_id,
                nombre: producto?.nombre ?? detalle.nombre_producto,
                mes: mesEnZonaHoraria(pedido.creado_en),
                subtotalCentavos: Math.round(detalle.subtotal * 100),
                cantidadMillesimas: Math.round(detalle.cantidad * 1000),
            });
        }
    }

    return { cantidadComprobantes, lineas };
}

function acumularProducto(
    mapa: Map<
        number,
        { unidadesMillesimas: number; ingresosCentavos: number; nombre: string }
    >,
    linea: LineaNormalizada,
): void {
    const actual = mapa.get(linea.productoId) ?? {
        unidadesMillesimas: 0,
        ingresosCentavos: 0,
        nombre: linea.nombre,
    };
    actual.unidadesMillesimas += linea.cantidadMillesimas;
    actual.ingresosCentavos += linea.subtotalCentavos;
    mapa.set(linea.productoId, actual);
}

function construirResumenProducto(
    productoId: number,
    resumen: { unidadesMillesimas: number; ingresosCentavos: number; nombre: string },
    totalCentavos: number,
    totalMillesimas: number,
): ProductoMesEstadistica {
    const unidades = resumen.unidadesMillesimas / 1000;
    const ingresos = resumen.ingresosCentavos / 100;
    return {
        producto_id: productoId,
        nombre: resumen.nombre,
        unidades_vendidas: unidades,
        ingresos,
        precio_promedio: unidades === 0 ? 0 : redondear(ingresos / unidades, 2),
        participacion_ingresos:
            totalCentavos === 0
                ? 0
                : redondear(resumen.ingresosCentavos / totalCentavos, 4),
        participacion_unidades:
            totalMillesimas === 0
                ? 0
                : redondear(resumen.unidadesMillesimas / totalMillesimas, 4),
    };
}

function ordenarProductos(
    productos: ProductoMesEstadistica[],
    orden: 'ingresos' | 'unidades',
): ProductoMesEstadistica[] {
    return productos.sort(
        (a, b) =>
            (orden === 'unidades'
                ? b.unidades_vendidas - a.unidades_vendidas || b.ingresos - a.ingresos
                : b.ingresos - a.ingresos ||
                  b.unidades_vendidas - a.unidades_vendidas) ||
            a.producto_id - b.producto_id,
    );
}

function redondear(valor: number, decimales: number): number {
    const factor = 10 ** decimales;
    return Math.round((valor + Number.EPSILON) * factor) / factor;
}
