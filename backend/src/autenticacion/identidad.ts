import type { Request } from 'express';
import type { DatosAplicacion } from '../database/modelos';
import { verificarTokenAcceso } from './seguridad';

export function obtenerUsuarioIdAutenticado(
    req: Request,
    datos: Pick<DatosAplicacion, 'usuarios'>,
    secretoJwt: string,
): number | null {
    const token = req.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    const usuarioId = token ? verificarTokenAcceso(token, secretoJwt) : null;
    if (!usuarioId) {
        return null;
    }

    return datos.usuarios.some((item) => item.id === usuarioId && item.activo)
        ? usuarioId
        : null;
}
