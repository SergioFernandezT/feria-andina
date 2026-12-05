import { type Request, type RequestHandler, type Response, Router } from 'express';
import type { ContextoCooperativa } from '../autenticacion/middlewareCooperativa';
import {
    type CambiosProducto,
    type ProductoNuevo,
    type RepositorioProductos,
} from './repositorio';

const PRECIO_MAXIMO = 9_999_999_999.99;
const CAMPOS_PRODUCTO = ['sku', 'nombre', 'descripcion', 'precio'] as const;
const CAMPOS_MODIFICABLES = [...CAMPOS_PRODUCTO, 'activo'] as const;

export function crearRouterProductos(
    repositorio: RepositorioProductos,
    autenticar: RequestHandler,
) {
    const router = Router();
    router.use(autenticar);

    router.get('/', async (req, res) => {
        const contexto = obtenerContexto(req, res);
        if (!contexto) {
            return;
        }

        const claves = Object.keys(req.query);
        if (claves.some((clave) => clave !== 'incluirInactivos')) {
            return res.status(400).json({ error: 'Parámetro de consulta inválido' });
        }

        const incluirInactivos = req.query.incluirInactivos;
        if (
            incluirInactivos !== undefined &&
            incluirInactivos !== 'true' &&
            incluirInactivos !== 'false'
        ) {
            return res.status(400).json({ error: 'Parámetro incluirInactivos inválido' });
        }

        if (incluirInactivos === 'true' && contexto.rol !== 'admin') {
            return res.status(403).json({ error: 'Permisos insuficientes' });
        }

        return res
            .status(200)
            .json(await repositorio.listar(contexto.cooperativaId, incluirInactivos === 'true'));
    });

    router.post('/', async (req, res) => {
        const contexto = exigirAdmin(req, res);
        if (!contexto) {
            return;
        }

        const nuevo = validarProductoNuevo(req.body);
        if (!nuevo) {
            return res.status(400).json({ error: 'Cuerpo de producto inválido' });
        }

        const resultado = await repositorio.crear(contexto.cooperativaId, nuevo);
        if (resultado.estado === 'sku_duplicado') {
            return res.status(409).json({ error: 'El SKU ya existe en la cooperativa' });
        }

        return res.status(201).json(resultado.producto);
    });

    router.get('/:productoId', async (req: Request<{ productoId: string }>, res) => {
        const contexto = obtenerContexto(req, res);
        if (!contexto) {
            return;
        }

        const productoId = parsearProductoId(req.params.productoId);
        if (productoId === null) {
            return res.status(400).json({ error: 'ID de producto inválido' });
        }

        const producto = await repositorio.obtenerPorId(
            productoId,
            contexto.cooperativaId,
            contexto.rol === 'admin',
        );
        if (!producto) {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }

        return res.status(200).json(producto);
    });

    router.patch('/:productoId', async (req: Request<{ productoId: string }>, res) => {
        const contexto = exigirAdmin(req, res);
        if (!contexto) {
            return;
        }

        const productoId = parsearProductoId(req.params.productoId);
        if (productoId === null) {
            return res.status(400).json({ error: 'ID de producto inválido' });
        }

        const cambios = validarCambiosProducto(req.body);
        if (!cambios) {
            return res.status(400).json({ error: 'Cuerpo de producto inválido' });
        }

        const resultado = await repositorio.modificar(
            productoId,
            contexto.cooperativaId,
            cambios,
        );
        if (resultado.estado === 'no_encontrado') {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }
        if (resultado.estado === 'sku_duplicado') {
            return res.status(409).json({ error: 'El SKU ya existe en la cooperativa' });
        }

        return res.status(200).json(resultado.producto);
    });

    router.delete('/:productoId', async (req: Request<{ productoId: string }>, res) => {
        const contexto = exigirAdmin(req, res);
        if (!contexto) {
            return;
        }

        const productoId = parsearProductoId(req.params.productoId);
        if (productoId === null) {
            return res.status(400).json({ error: 'ID de producto inválido' });
        }

        const eliminado = await repositorio.darDeBaja(productoId, contexto.cooperativaId);
        if (!eliminado) {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }

        return res.status(204).end();
    });

    return router;
}

function obtenerContexto(req: Request, res: Response): ContextoCooperativa | undefined {
    if (!req.contextoCooperativa) {
        res.status(401).json({ error: 'Autenticación requerida' });
        return undefined;
    }

    return req.contextoCooperativa;
}

function exigirAdmin(req: Request, res: Response): ContextoCooperativa | undefined {
    const contexto = obtenerContexto(req, res);
    if (!contexto) {
        return undefined;
    }

    if (contexto.rol !== 'admin') {
        res.status(403).json({ error: 'Permisos insuficientes' });
        return undefined;
    }

    return contexto;
}

function parsearProductoId(valor: string): number | null {
    if (!/^[1-9]\d*$/.test(valor)) {
        return null;
    }

    const productoId = Number(valor);
    return Number.isSafeInteger(productoId) ? productoId : null;
}

function validarProductoNuevo(valor: unknown): ProductoNuevo | null {
    if (!esRegistro(valor) || !tieneSoloCampos(valor, CAMPOS_PRODUCTO)) {
        return null;
    }

    const nombre = textoNoVacio(valor.nombre);
    const sku = textoOpcional(valor, 'sku');
    const descripcion = textoOpcional(valor, 'descripcion');

    if (
        !nombre ||
        sku === undefined ||
        descripcion === undefined ||
        !esPrecioValido(valor.precio)
    ) {
        return null;
    }

    return { nombre, sku, descripcion, precio: valor.precio };
}

function validarCambiosProducto(valor: unknown): CambiosProducto | null {
    if (
        !esRegistro(valor) ||
        Object.keys(valor).length === 0 ||
        !tieneSoloCampos(valor, CAMPOS_MODIFICABLES)
    ) {
        return null;
    }

    const cambios: CambiosProducto = {};

    if ('nombre' in valor) {
        const nombre = textoNoVacio(valor.nombre);
        if (!nombre) {
            return null;
        }
        cambios.nombre = nombre;
    }

    if ('sku' in valor) {
        const sku = textoOpcional(valor, 'sku');
        if (sku === undefined) {
            return null;
        }
        cambios.sku = sku;
    }

    if ('descripcion' in valor) {
        const descripcion = textoOpcional(valor, 'descripcion');
        if (descripcion === undefined) {
            return null;
        }
        cambios.descripcion = descripcion;
    }

    if ('precio' in valor) {
        if (!esPrecioValido(valor.precio)) {
            return null;
        }
        cambios.precio = valor.precio;
    }

    if ('activo' in valor) {
        if (typeof valor.activo !== 'boolean') {
            return null;
        }
        cambios.activo = valor.activo;
    }

    return cambios;
}

function textoOpcional(
    valor: Record<string, unknown>,
    campo: 'sku' | 'descripcion',
): string | null | undefined {
    if (!(campo in valor) || valor[campo] === null) {
        return null;
    }

    return textoNoVacio(valor[campo]);
}

function textoNoVacio(valor: unknown): string | null {
    if (typeof valor !== 'string') {
        return null;
    }

    const texto = valor.trim();
    return texto.length > 0 ? texto : null;
}

function esPrecioValido(valor: unknown): valor is number {
    return (
        typeof valor === 'number' &&
        Number.isFinite(valor) &&
        valor >= 0 &&
        valor <= PRECIO_MAXIMO &&
        Math.round(valor * 100) / 100 === valor
    );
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
