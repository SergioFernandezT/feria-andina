import { type Request, type RequestHandler, type Response, Router } from 'express';
import type { ContextoCliente } from '../autenticacion/middlewareCliente';
import type { ContextoCooperativa } from '../autenticacion/middlewareCooperativa';
import type { EstadoPedido } from '../database/modelos';
import type { ItemPedidoNuevo, RepositorioPedidos } from './repositorio';

const ESTADOS_PEDIDO: readonly EstadoPedido[] = [
    'recibido',
    'preparado',
    'entregado',
    'cancelado',
];

export function crearRouterCatalogo(
    repositorio: RepositorioPedidos,
    autenticarComprador: RequestHandler,
) {
    const router = Router();
    router.use(autenticarComprador);

    router.get('/', async (req, res) => {
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }
        return res.status(200).json(await repositorio.listarCatalogo());
    });

    return router;
}

export function crearRouterPedidosComprador(
    repositorio: RepositorioPedidos,
    autenticarComprador: RequestHandler,
) {
    const router = Router();
    router.use(autenticarComprador);

    router.get('/', async (req, res) => {
        const contexto = obtenerContextoCliente(req, res);
        if (!contexto) {
            return;
        }
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        return res.status(200).json(await repositorio.listarComprador(contexto.clienteId));
    });

    router.post('/', async (req, res) => {
        const contexto = obtenerContextoCliente(req, res);
        if (!contexto) {
            return;
        }
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const items = validarItemsPedido(req.body);
        if (!items) {
            return res.status(400).json({ error: 'Cuerpo de pedido inválido' });
        }

        const resultado = await repositorio.crear(contexto.clienteId, items);
        if (resultado.estado === 'producto_no_disponible') {
            return res.status(404).json({ error: 'Producto no disponible' });
        }
        if (resultado.estado === 'cooperativas_distintas') {
            return res
                .status(400)
                .json({ error: 'Un pedido solo puede contener productos de una cooperativa' });
        }
        if (resultado.estado === 'stock_insuficiente') {
            return res.status(409).json({ error: 'Stock insuficiente para confirmar el pedido' });
        }

        return res.status(201).json(resultado.pedido);
    });

    router.get('/:pedidoId', async (req: Request<{ pedidoId: string }>, res) => {
        const contexto = obtenerContextoCliente(req, res);
        if (!contexto) {
            return;
        }
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const pedidoId = parsearPedidoId(req.params.pedidoId);
        if (pedidoId === null) {
            return res.status(400).json({ error: 'ID de pedido inválido' });
        }

        const pedido = await repositorio.obtenerComprador(pedidoId, contexto.clienteId);
        if (!pedido) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        return res.status(200).json(pedido);
    });

    router.post('/:pedidoId/cancelacion', async (req: Request<{ pedidoId: string }>, res) => {
        const contexto = obtenerContextoCliente(req, res);
        if (!contexto) {
            return;
        }
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const pedidoId = parsearPedidoId(req.params.pedidoId);
        if (pedidoId === null) {
            return res.status(400).json({ error: 'ID de pedido inválido' });
        }
        if (req.body !== undefined) {
            return res.status(400).json({ error: 'La cancelación no admite un cuerpo' });
        }

        const resultado = await repositorio.cancelar(pedidoId, contexto.clienteId);
        if (resultado.estado === 'no_encontrado') {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }
        if (resultado.estado === 'no_cancelable') {
            return res.status(409).json({ error: 'El pedido ya no se puede cancelar' });
        }

        return res.status(200).json(resultado.pedido);
    });

    return router;
}

export function crearRouterPedidosCooperativa(
    repositorio: RepositorioPedidos,
    autenticarCooperativa: RequestHandler,
) {
    const router = Router();
    router.use(autenticarCooperativa);

    router.get('/', async (req, res) => {
        const contexto = obtenerContextoCooperativa(req, res);
        if (!contexto) {
            return;
        }

        const claves = Object.keys(req.query);
        if (claves.some((clave) => clave !== 'estado')) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const estado = req.query.estado;
        if (estado !== undefined && (typeof estado !== 'string' || !esEstadoPedido(estado))) {
            return res.status(400).json({ error: 'Parámetro estado inválido' });
        }

        return res
            .status(200)
            .json(await repositorio.listarCooperativa(contexto.cooperativaId, estado));
    });

    router.get('/:pedidoId', async (req: Request<{ pedidoId: string }>, res) => {
        const contexto = obtenerContextoCooperativa(req, res);
        if (!contexto) {
            return;
        }
        if (tieneConsulta(req)) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const pedidoId = parsearPedidoId(req.params.pedidoId);
        if (pedidoId === null) {
            return res.status(400).json({ error: 'ID de pedido inválido' });
        }

        const pedido = await repositorio.obtenerCooperativa(
            pedidoId,
            contexto.cooperativaId,
        );
        if (!pedido) {
            return res.status(404).json({ error: 'Pedido no encontrado' });
        }

        return res.status(200).json(pedido);
    });

    router.patch(
        '/:pedidoId/estado',
        async (req: Request<{ pedidoId: string }>, res) => {
            const contexto = obtenerContextoCooperativa(req, res);
            if (!contexto) {
                return;
            }
            if (tieneConsulta(req)) {
                return res.status(400).json({ error: 'Parámetro de consulta inválido' });
            }

            const pedidoId = parsearPedidoId(req.params.pedidoId);
            if (pedidoId === null) {
                return res.status(400).json({ error: 'ID de pedido inválido' });
            }

            const estado = validarNuevoEstado(req.body);
            if (!estado) {
                return res.status(400).json({ error: 'Cuerpo de estado inválido' });
            }

            const resultado = await repositorio.cambiarEstado(
                pedidoId,
                contexto.cooperativaId,
                estado,
            );
            if (resultado.estado === 'no_encontrado') {
                return res.status(404).json({ error: 'Pedido no encontrado' });
            }
            if (resultado.estado === 'transicion_invalida') {
                return res.status(409).json({ error: 'Transición de estado no permitida' });
            }

            return res.status(200).json(resultado.pedido);
        },
    );

    return router;
}

function obtenerContextoCliente(
    req: Request,
    res: Response,
): ContextoCliente | undefined {
    if (!req.contextoCliente) {
        res.status(403).json({ error: 'Se requiere un perfil de comprador' });
        return undefined;
    }

    return req.contextoCliente;
}

function obtenerContextoCooperativa(
    req: Request,
    res: Response,
): ContextoCooperativa | undefined {
    if (!req.contextoCooperativa) {
        res.status(403).json({ error: 'Se requiere una membresía de cooperativa' });
        return undefined;
    }

    return req.contextoCooperativa;
}

function parsearPedidoId(valor: string): number | null {
    if (!/^[1-9]\d*$/.test(valor)) {
        return null;
    }

    const pedidoId = Number(valor);
    return Number.isSafeInteger(pedidoId) ? pedidoId : null;
}

function validarItemsPedido(valor: unknown): ItemPedidoNuevo[] | null {
    if (
        !esRegistro(valor) ||
        !tieneSoloCampos(valor, ['items']) ||
        !Array.isArray(valor.items) ||
        valor.items.length === 0
    ) {
        return null;
    }

    const items: ItemPedidoNuevo[] = [];
    const productosVistos = new Set<number>();
    for (const valorItem of valor.items) {
        if (
            !esRegistro(valorItem) ||
            !tieneSoloCampos(valorItem, ['producto_id', 'cantidad']) ||
            !esProductoIdValido(valorItem.producto_id) ||
            !esCantidadValida(valorItem.cantidad)
        ) {
            return null;
        }

        const productoId = valorItem.producto_id;
        if (productosVistos.has(productoId)) {
            return null;
        }
        productosVistos.add(productoId);
        items.push({ producto_id: productoId, cantidad: valorItem.cantidad });
    }

    return items;
}

function validarNuevoEstado(valor: unknown): 'preparado' | 'entregado' | null {
    if (
        !esRegistro(valor) ||
        !tieneSoloCampos(valor, ['estado']) ||
        (valor.estado !== 'preparado' && valor.estado !== 'entregado')
    ) {
        return null;
    }

    return valor.estado;
}

function esCantidadValida(valor: unknown): valor is number {
    return (
        typeof valor === 'number' &&
        Number.isFinite(valor) &&
        valor > 0 &&
        valor <= 999_999_999.999 &&
        Math.round(valor * 1000) / 1000 === valor
    );
}

function esProductoIdValido(valor: unknown): valor is number {
    return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

function esEstadoPedido(valor: string): valor is EstadoPedido {
    return ESTADOS_PEDIDO.includes(valor as EstadoPedido);
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
    return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function tieneSoloCampos(
    valor: Record<string, unknown>,
    camposPermitidos: readonly string[],
): boolean {
    return Object.keys(valor).every((campo) => camposPermitidos.includes(campo));
}

function tieneConsulta(req: Request): boolean {
    return Object.keys(req.query).length > 0;
}
