import type { Request } from 'express';
import { verificarTokenAcceso } from './seguridad';

export function obtenerUsuarioIdAutenticado(
    req: Request,
    secretoJwt: string,
): number | null {
    const token = req.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
    return token ? verificarTokenAcceso(token, secretoJwt) : null;
}
