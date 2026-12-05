import type { Request, RequestHandler } from 'express';
import type { DatosAplicacion } from '../database/modelos';
import { obtenerUsuarioIdAutenticado } from './identidad';

export interface ContextoCliente {
    usuarioId: number;
    clienteId: number;
}

declare global {
    namespace Express {
        interface Request {
            contextoCliente?: ContextoCliente;
        }
    }
}

export function crearMiddlewareCliente(
    datos: Pick<DatosAplicacion, 'usuarios' | 'clientes'>,
    secretoJwt: string,
): RequestHandler {
    return (req: Request, res, next) => {
        const usuarioId = obtenerUsuarioIdAutenticado(req, datos, secretoJwt);
        if (!usuarioId) {
            return res.status(401).json({ error: 'Autenticación requerida' });
        }

        const cliente = datos.clientes.find((item) => item.usuario_id === usuarioId);
        if (!cliente) {
            return res.status(403).json({ error: 'Se requiere un perfil de comprador' });
        }

        req.contextoCliente = { usuarioId, clienteId: cliente.id };
        return next();
    };
}
