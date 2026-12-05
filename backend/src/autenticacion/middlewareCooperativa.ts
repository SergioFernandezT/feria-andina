import type { Request, RequestHandler } from 'express';
import type { RepositorioAutenticacion } from './repositorio';
import { obtenerUsuarioIdAutenticado } from './identidad';

export interface ContextoCooperativa {
    usuarioId: number;
    cooperativaId: number;
    rol: 'admin' | 'vendedor';
}

declare global {
    namespace Express {
        interface Request {
            contextoCooperativa?: ContextoCooperativa;
        }
    }
}

export function crearMiddlewareCooperativa(
    repositorio: Pick<RepositorioAutenticacion, 'usuarioActivo' | 'membresiasActivas'>,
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

        const membresias = await repositorio.membresiasActivas(usuarioId);

        if (membresias.length === 0) {
            return res.status(403).json({ error: 'El usuario no tiene una membresía activa' });
        }

        if (membresias.length > 1) {
            return res.status(403).json({ error: 'No se pudo determinar la cooperativa activa' });
        }

        const [membresia] = membresias;
        if (membresia.rol !== 'admin' && membresia.rol !== 'vendedor') {
            return res.status(403).json({ error: 'Rol de cooperativa inválido' });
        }

        req.contextoCooperativa = {
            usuarioId,
            cooperativaId: membresia.cooperativa_id,
            rol: membresia.rol,
        };

        return next();
    };
}
