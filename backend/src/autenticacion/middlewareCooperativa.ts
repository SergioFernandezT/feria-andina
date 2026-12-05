import type { Request, RequestHandler } from 'express';
import type { DatosAplicacion } from '../database/modelos';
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
    datos: Pick<DatosAplicacion, 'usuarios' | 'cooperativa_usuarios'>,
    secretoJwt: string,
): RequestHandler {
    return (req, res, next) => {
        const usuarioId = obtenerUsuarioIdAutenticado(req, datos, secretoJwt);
        if (!usuarioId) {
            return res.status(401).json({ error: 'Autenticación requerida' });
        }

        const membresias = datos.cooperativa_usuarios.filter(
            (item) => item.usuario_id === usuarioId && item.activo,
        );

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
