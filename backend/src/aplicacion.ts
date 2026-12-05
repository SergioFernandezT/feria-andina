import express, { Request, Response } from 'express';
import { crearRouterAutenticacion, type DatosAutenticacion } from './autenticacion/rutas';
import baseDatos from './database/db.json';
import { rutasProductos } from './productos/rutas';

export function crearAplicacion(
    secretoJwt: string,
    datosAutenticacion: DatosAutenticacion = baseDatos,
) {
    if (Buffer.byteLength(secretoJwt, 'utf8') < 32) {
        throw new Error('AUTH_JWT_SECRET debe tener al menos 32 bytes');
    }

    const aplicacion = express();

    aplicacion.use(express.json());

    aplicacion.get('/', (req: Request, res: Response) => {
        res.send('Express funcionando con TypeScript');
    });

    aplicacion.use('/api/auth', crearRouterAutenticacion(datosAutenticacion, secretoJwt));
    aplicacion.use('/api/productos', rutasProductos);

    return aplicacion;
}