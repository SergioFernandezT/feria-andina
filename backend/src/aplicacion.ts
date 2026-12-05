import express, { type ErrorRequestHandler, Request, Response } from 'express';
import { crearMiddlewareCooperativa } from './autenticacion/middlewareCooperativa';
import { crearRouterAutenticacion } from './autenticacion/rutas';
import baseDatos from './database/db.json';
import type { DatosAplicacion } from './database/modelos';
import { guardarDatos } from './database/persistencia';
import { crearRepositorioProductos } from './productos/repositorio';
import { crearRouterProductos } from './productos/rutas';

export function crearAplicacion(
    secretoJwt: string,
    datos: DatosAplicacion = baseDatos,
    guardar: (datos: DatosAplicacion) => Promise<void> = guardarDatos,
) {
    if (Buffer.byteLength(secretoJwt, 'utf8') < 32) {
        throw new Error('AUTH_JWT_SECRET debe tener al menos 32 bytes');
    }

    const aplicacion = express();

    aplicacion.use(express.json());

    aplicacion.get('/', (req: Request, res: Response) => {
        res.send('Express funcionando con TypeScript');
    });

    aplicacion.use('/api/auth', crearRouterAutenticacion(datos, secretoJwt));
    aplicacion.use(
        '/api/productos',
        crearRouterProductos(
            crearRepositorioProductos(datos, guardar),
            crearMiddlewareCooperativa(datos, secretoJwt),
        ),
    );
    aplicacion.use(middlewareErrores);

    return aplicacion;
}

const middlewareErrores: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (esErrorParseoJson(error)) {
        return res.status(400).json({ error: 'JSON inválido' });
    }

    console.error(error);
    return res.status(500).json({ error: 'Error interno del servidor' });
};

function esErrorParseoJson(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'type' in error &&
        error.type === 'entity.parse.failed'
    );
}