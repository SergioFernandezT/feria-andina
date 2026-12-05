import type { Request, RequestHandler } from 'express';
import type { DatosAplicacion } from '../database/modelos';
import { verificarTokenAcceso } from './seguridad';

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
        const token = leerTokenBearer(req);
        const usuarioId = token ? verificarTokenAcceso(token, secretoJwt) : null;

        if (!usuarioId) {
            return res.status(401).json({ error: 'Autenticación requerida' });
        }

        const usuario = datos.usuarios.find((item) => item.id === usuarioId && item.activo);
        if (!usuario) {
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

function leerTokenBearer(req: Request): string | null {
    const coincidencia = req.get('authorization')?.match(/^Bearer ([^\s]+)$/i);
    return coincidencia?.[1] ?? null;
}
