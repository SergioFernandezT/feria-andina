import { createServer, Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../aplicacion';

const SECRETO_PRUEBA = 'secreto-de-prueba-para-autenticacion-32-bytes';

let servidor: Server;
let urlBase: string;

beforeAll(async () => {
    servidor = createServer(crearAplicacion(SECRETO_PRUEBA));

    await new Promise<void>((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });

    const direccion = servidor.address();

    if (!direccion || typeof direccion === 'string') {
        throw new Error('No se pudo iniciar el servidor de pruebas');
    }

    urlBase = `http://127.0.0.1:${direccion.port}`;
});

afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
        servidor.close((error) => {
            if (error) {
                reject(error);
                return;
            }

            resolve();
        });
    });
});

async function solicitarProducto(productoId: string): Promise<{ estado: number; cuerpo: unknown }> {
    const respuesta = await fetch(`${urlBase}/api/productos/${productoId}`);

    return {
        estado: respuesta.status,
        cuerpo: await respuesta.json(),
    };
}

describe('GET /api/productos/:productoId', () => {
    it('devuelve el producto junto con su stock', async () => {
        const respuesta = await solicitarProducto('1');

        expect(respuesta.estado).toBe(200);
        expect(respuesta.cuerpo).toMatchObject({
            id: 1,
            cooperativa_id: 1,
            nombre: 'Quinoa real',
            stock: 24,
        });
    });

    it('rechaza un identificador inválido', async () => {
        const respuesta = await solicitarProducto('abc');

        expect(respuesta.estado).toBe(400);
        expect(respuesta.cuerpo).toEqual({ error: 'ID de producto inválido' });
    });

    it('devuelve 404 para un producto inexistente', async () => {
        const respuesta = await solicitarProducto('999');

        expect(respuesta.estado).toBe(404);
        expect(respuesta.cuerpo).toEqual({ error: 'Producto no encontrado' });
    });
});
