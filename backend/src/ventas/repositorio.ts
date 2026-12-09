import type { DatosAplicacion } from '../database/modelos';
import type { RepositorioDatos } from '../database/repositorioDatos';

export const ZONA_HORARIA_VENTAS = 'America/Argentina/Buenos_Aires';

const FORMATEADOR_FECHA_LOCAL = new Intl.DateTimeFormat('en', {
    timeZone: ZONA_HORARIA_VENTAS,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

export interface PeriodoEstadisticasVentas {
    desde: string;
    hasta: string;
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
    participacion: number;
}

export interface EstadisticasVentas {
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

            const ventas = (datos.ventas ?? []).filter(
                (venta) =>
                    venta.cooperativa_id === cooperativaId &&
                    venta.estado === 'confirmada' &&
                    fechaEnPeriodo(venta.fecha, periodo.desde, periodo.hasta),
            );
            const ventasPorId = new Map(ventas.map((venta) => [venta.id, venta]));
            const detalles = (datos.detalle_venta ?? []).filter(
                (detalle) =>
                    detalle.cooperativa_id === cooperativaId &&
                    ventasPorId.has(detalle.venta_id),
            );
            const detallePorProducto = new Map<
                number,
                {
                    unidadesMillesimas: number;
                    ingresosCentavos: number;
                    nombre: string;
                }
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

            for (const detalle of detalles) {
                const producto = datos.productos.find(
                    (item) =>
                        item.id === detalle.producto_id &&
                        item.cooperativa_id === cooperativaId,
                );
                if (!producto) {
                    throw new Error(
                        `No existe el producto ${detalle.producto_id} de la venta ${detalle.venta_id}`,
                    );
                }

                const venta = ventasPorId.get(detalle.venta_id);
                if (!venta) {
                    throw new Error(`No existe la venta ${detalle.venta_id} del detalle`);
                }

                const subtotalCentavos = Math.round(detalle.subtotal * 100);
                const cantidadMillesimas = Math.round(detalle.cantidad * 1000);
                const mes = mesEnZonaHoraria(venta.fecha);
                ingresosCentavos += subtotalCentavos;
                unidadesMillesimas += cantidadMillesimas;
                acumularPorMes(ingresosPorMes, mes, subtotalCentavos, cantidadMillesimas);

                const productoActual = detallePorProducto.get(detalle.producto_id) ?? {
                    unidadesMillesimas: 0,
                    ingresosCentavos: 0,
                    nombre: producto.nombre,
                };
                productoActual.unidadesMillesimas += cantidadMillesimas;
                productoActual.ingresosCentavos += subtotalCentavos;
                detallePorProducto.set(detalle.producto_id, productoActual);

                if (periodo.productoId === detalle.producto_id) {
                    acumularPorMes(
                        ingresosProductoPorMes,
                        mes,
                        subtotalCentavos,
                        cantidadMillesimas,
                    );
                }
            }

            const cantidadVentas = ventas.length;
            const ingresos = ingresosCentavos / 100;
            const meses = mesesDelPeriodo(periodo.desde, periodo.hasta);
            const porMes = completarMeses(meses, ingresosPorMes);
            const productos = [...detallePorProducto.entries()]
                .map(([productoId, resumen]) => ({
                    producto_id: productoId,
                    nombre: resumen.nombre,
                    unidades_vendidas: resumen.unidadesMillesimas / 1000,
                    ingresos: resumen.ingresosCentavos / 100,
                    participacion:
                        ingresosCentavos === 0
                            ? 0
                            : redondear(resumen.ingresosCentavos / ingresosCentavos, 4),
                }))
                .sort(
                    (a, b) =>
                        (periodo.ordenProducto === 'unidades'
                            ? b.unidades_vendidas - a.unidades_vendidas ||
                              b.ingresos - a.ingresos
                            : b.ingresos - a.ingresos ||
                              b.unidades_vendidas - a.unidades_vendidas) ||
                        a.producto_id - b.producto_id,
                )
                .slice(0, 10);

            return {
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

function redondear(valor: number, decimales: number): number {
    const factor = 10 ** decimales;
    return Math.round((valor + Number.EPSILON) * factor) / factor;
}
