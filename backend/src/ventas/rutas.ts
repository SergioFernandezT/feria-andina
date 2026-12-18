import { type Request, type RequestHandler, type Response, Router } from 'express';
import type { ContextoCooperativa } from '../autenticacion/middlewareCooperativa';
import type { RepositorioVentas } from './repositorio';

const MESES_MAXIMOS = 60;
const PARAMETROS_PERMITIDOS = new Set([
    'desde',
    'hasta',
    'fuente',
    'producto_id',
    'orden_producto',
]);

export function crearRouterEstadisticasVentas(
    repositorio: RepositorioVentas,
    autenticarCooperativa: RequestHandler,
) {
    const router = Router();
    router.use(autenticarCooperativa);

    router.get('/', async (req, res) => {
        const contexto = exigirAdmin(req, res);
        if (!contexto) {
            return;
        }

        const periodo = validarPeriodo(req.query);
        if (!periodo) {
            return res.status(400).json({ error: 'Parámetros de estadísticas inválidos' });
        }

        const estadisticas = await repositorio.obtenerEstadisticas(
            contexto.cooperativaId,
            periodo,
        );
        if (!estadisticas) {
            return res.status(404).json({ error: 'Producto no encontrado en la cooperativa' });
        }

        return res.status(200).json(estadisticas);
    });

    return router;
}

function exigirAdmin(
    req: Request,
    res: Response,
): ContextoCooperativa | undefined {
    const contexto = req.contextoCooperativa;
    if (!contexto) {
        res.status(401).json({ error: 'Autenticación requerida' });
        return undefined;
    }

    if (contexto.rol !== 'admin') {
        res.status(403).json({ error: 'Permisos insuficientes' });
        return undefined;
    }

    return contexto;
}

function validarPeriodo(
    query: Request['query'],
):
    | {
          desde: string;
          hasta: string;
          fuente: 'ventas' | 'pedidos' | 'ambas';
          productoId?: number;
          ordenProducto: 'ingresos' | 'unidades';
      }
    | undefined {
    if (
        Object.keys(query).some((clave) => !PARAMETROS_PERMITIDOS.has(clave)) ||
        typeof query.desde !== 'string' ||
        typeof query.hasta !== 'string' ||
        !esFechaValida(query.desde) ||
        !esFechaValida(query.hasta) ||
        query.desde > query.hasta ||
        cantidadMeses(query.desde, query.hasta) > MESES_MAXIMOS
    ) {
        return undefined;
    }

    const fuente = query.fuente ?? 'ventas';
    if (fuente !== 'ventas' && fuente !== 'pedidos' && fuente !== 'ambas') {
        return undefined;
    }

    const ordenProducto = query.orden_producto ?? 'ingresos';
    if (ordenProducto !== 'ingresos' && ordenProducto !== 'unidades') {
        return undefined;
    }

    if (query.producto_id === undefined) {
        return { desde: query.desde, hasta: query.hasta, fuente, ordenProducto };
    }

    if (typeof query.producto_id !== 'string' || !/^[1-9]\d*$/.test(query.producto_id)) {
        return undefined;
    }

    const productoId = Number(query.producto_id);
    if (!Number.isSafeInteger(productoId)) {
        return undefined;
    }

    return { desde: query.desde, hasta: query.hasta, fuente, productoId, ordenProducto };
}

function esFechaValida(valor: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number(valor.slice(0, 4)) < 1) {
        return false;
    }

    const fecha = new Date(`${valor}T00:00:00.000Z`);
    return (
        Number.isFinite(fecha.getTime()) &&
        fecha.toISOString().slice(0, 10) === valor
    );
}

function cantidadMeses(desde: string, hasta: string): number {
    const [anioInicial, mesInicial] = desde.split('-').map(Number);
    const [anioFinal, mesFinal] = hasta.split('-').map(Number);
    return (anioFinal - anioInicial) * 12 + mesFinal - mesInicial + 1;
}
