import express, { type ErrorRequestHandler, Request, Response } from 'express';
import { crearMiddlewareCliente } from './autenticacion/middlewareCliente';
import { crearMiddlewareCooperativa } from './autenticacion/middlewareCooperativa';
import { crearRouterAutenticacion } from './autenticacion/rutas';
import type { RepositoriosAplicacion } from './database/repositoriosAplicacion';
import {
    crearRouterCatalogo,
    crearRouterPedidosComprador,
    crearRouterPedidosCooperativa,
} from './pedidos/rutas';
import { crearRouterProductos } from './productos/rutas';
import { crearRouterEstadisticasVentas } from './ventas/rutas';

export function crearAplicacion(
    secretoJwt: string,
    repositorios: RepositoriosAplicacion,
) {
    if (Buffer.byteLength(secretoJwt, 'utf8') < 32) {
        throw new Error('AUTH_JWT_SECRET debe tener al menos 32 bytes');
    }

    const aplicacion = express();

    aplicacion.use(express.json());

    aplicacion.get('/', (req: Request, res: Response) => {
        res.send('Express funcionando con TypeScript');
    });

    aplicacion.use(
        '/api/auth',
        crearRouterAutenticacion(repositorios.autenticacion, secretoJwt),
    );
    aplicacion.use(
        '/api/catalogo',
        crearRouterCatalogo(
            repositorios.pedidos,
            crearMiddlewareCliente(repositorios.autenticacion, secretoJwt),
        ),
    );
    aplicacion.use(
        '/api/pedidos',
        crearRouterPedidosComprador(
            repositorios.pedidos,
            crearMiddlewareCliente(repositorios.autenticacion, secretoJwt),
        ),
    );
    aplicacion.use(
        '/api/cooperativa/pedidos',
        crearRouterPedidosCooperativa(
            repositorios.pedidos,
            crearMiddlewareCooperativa(repositorios.autenticacion, secretoJwt),
        ),
    );
    aplicacion.use(
        '/api/productos',
        crearRouterProductos(
            repositorios.productos,
            crearMiddlewareCooperativa(repositorios.autenticacion, secretoJwt),
        ),
    );
    aplicacion.use(
        '/api/cooperativa/estadisticas/ventas',
        crearRouterEstadisticasVentas(
            repositorios.ventas,
            crearMiddlewareCooperativa(repositorios.autenticacion, secretoJwt),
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