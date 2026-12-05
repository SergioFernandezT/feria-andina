import type { Request, RequestHandler } from 'express';
import type { RepositorioAutenticacion } from './repositorio';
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
    repositorio: Pick<RepositorioAutenticacion, 'usuarioActivo' | 'clienteIdPorUsuario'>,
    secretoJwt: string,
): RequestHandler {
    return async (req: Request, res, next) => {
        const usuarioId = obtenerUsuarioIdAutenticado(req, secretoJwt);
        if (!usuarioId) {
            return res.status(401).json({ error: 'Autenticación requerida' });
        }

        if (!(await repositorio.usuarioActivo(usuarioId))) {
            return res.status(401).json({ error: 'Autenticación requerida' });
        }

        const clienteId = await repositorio.clienteIdPorUsuario(usuarioId);
        if (clienteId === null) {
            return res.status(403).json({ error: 'Se requiere un perfil de comprador' });
        }

        req.contextoCliente = { usuarioId, clienteId };
        return next();
    };
}
