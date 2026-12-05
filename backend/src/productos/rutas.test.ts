import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { crearTokenAcceso } from '../autenticacion/seguridad';
import { crearAplicacion } from '../aplicacion';
import baseDatos from '../database/db.json';
import type { DatosAplicacion } from '../database/modelos';
import { crearRepositoriosMemoria } from '../database/repositoriosMemoria';

const SECRETO_PRUEBA = 'secreto-de-prueba-para-autenticacion-32-bytes';
const TOKEN_VENDEDOR = crearTokenAcceso(4, SECRETO_PRUEBA);
const TOKEN_ADMIN_MIEL = crearTokenAcceso(6, SECRETO_PRUEBA);
const TOKEN_ADMIN_VALLE = crearTokenAcceso(7, SECRETO_PRUEBA);
const TOKEN_COMPRADOR = crearTokenAcceso(5, SECRETO_PRUEBA);
const DATOS_BASE: DatosAplicacion = baseDatos;

let servidor: Server;
let urlBase: string;
let datosGuardados: DatosAplicacion[];

beforeEach(async () => {
    datosGuardados = [];
    servidor = createServer(
        crearAplicacion(
            SECRETO_PRUEBA,
            crearRepositoriosMemoria(crearDatosPrueba(), async (datos) => {
                datosGuardados.push(datos);
            }),
        ),
    );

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

afterEach(async () => {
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

function crearDatosPrueba(): DatosAplicacion {
    return {
        cooperativas: DATOS_BASE.cooperativas.map((item) => ({ ...item })),
        usuarios: [
            ...DATOS_BASE.usuarios.map((item) => ({ ...item })),
            {
                id: 6,
                nombre: 'Admin Miel',
                email: 'admin-miel@feria-andina.test',
                activo: true,
                creado_en: '2026-12-05T00:00:00Z',
            },
            {
                id: 7,
                nombre: 'Admin Valle',
                email: 'admin-valle@feria-andina.test',
                activo: true,
                creado_en: '2026-12-05T00:00:00Z',
            },
        ],
        cooperativa_usuarios: [
            ...DATOS_BASE.cooperativa_usuarios.map((item) => ({ ...item })),
            { cooperativa_id: 2, usuario_id: 6, rol: 'admin', activo: true },
            { cooperativa_id: 1, usuario_id: 7, rol: 'admin', activo: true },
        ],
        credenciales_usuario: DATOS_BASE.credenciales_usuario.map((item) => ({ ...item })),
        clientes: DATOS_BASE.clientes.map((item) => ({ ...item })),
        productos: DATOS_BASE.productos.map((item) => ({ ...item })),
        existencias: DATOS_BASE.existencias.map((item) => ({ ...item })),
        pedidos: DATOS_BASE.pedidos.map((item) => ({ ...item })),
        detalle_pedido: DATOS_BASE.detalle_pedido.map((item) => ({ ...item })),
        movimientos_stock: DATOS_BASE.movimientos_stock.map((item) => ({ ...item })),
    };
}

async function solicitar(
    ruta: string,
    token?: string,
    metodo = 'GET',
    cuerpo?: unknown,
): Promise<{ estado: number; cuerpo: unknown }> {
    const encabezados: Record<string, string> = {};
    if (token) {
        encabezados.authorization = `Bearer ${token}`;
    }

    const opciones: RequestInit = { method: metodo, headers: encabezados };
    if (cuerpo !== undefined) {
        encabezados['content-type'] = 'application/json';
        opciones.body = JSON.stringify(cuerpo);
    }

    const respuesta = await fetch(`${urlBase}${ruta}`, opciones);
    const texto = await respuesta.text();

    return {
        estado: respuesta.status,
        cuerpo: texto ? (JSON.parse(texto) as unknown) : undefined,
    };
}

describe('ABM de productos', () => {
    it('requiere autenticación para listar', async () => {
        const respuesta = await solicitar('/api/productos');

        expect(respuesta.estado).toBe(401);
        expect(respuesta.cuerpo).toEqual({ error: 'Autenticación requerida' });
    });

    it('lista solo productos activos de la cooperativa autenticada e incluye stock', async () => {
        const respuesta = await solicitar('/api/productos', TOKEN_VENDEDOR);

        expect(respuesta.estado).toBe(200);
        expect(respuesta.cuerpo).toMatchObject([
            { id: 3, cooperativa_id: 2, nombre: 'Miel de abeja', stock: 12 },
            { id: 4, cooperativa_id: 2, nombre: 'Mermelada de frutos rojos', stock: 9 },
        ]);
    });

    it('rechaza IDs inválidos y oculta productos de otras cooperativas', async () => {
        const idInvalido = await solicitar('/api/productos/abc', TOKEN_VENDEDOR);
        const productoAjeno = await solicitar('/api/productos/1', TOKEN_VENDEDOR);

        expect(idInvalido.estado).toBe(400);
        expect(idInvalido.cuerpo).toEqual({ error: 'ID de producto inválido' });
        expect(productoAjeno.estado).toBe(404);
        expect(productoAjeno.cuerpo).toEqual({ error: 'Producto no encontrado' });
    });

    it('impide que vendedores escriban y que compradores sin membresía consulten productos', async () => {
        const altaVendedor = await solicitar(
            '/api/productos',
            TOKEN_VENDEDOR,
            'POST',
            { nombre: 'Producto no permitido', precio: 100 },
        );
        const lecturaComprador = await solicitar('/api/productos', TOKEN_COMPRADOR);

        expect(altaVendedor.estado).toBe(403);
        expect(lecturaComprador.estado).toBe(403);
    });

    it('crea el producto con la cooperativa autenticada y stock inicial cero', async () => {
        const respuesta = await solicitar('/api/productos', TOKEN_ADMIN_MIEL, 'POST', {
            sku: 'VV-001',
            nombre: 'Nuevo producto',
            descripcion: 'Descripción',
            precio: 1200.5,
        });

        expect(respuesta.estado).toBe(201);
        expect(respuesta.cuerpo).toMatchObject({
            id: 6,
            cooperativa_id: 2,
            sku: 'VV-001',
            nombre: 'Nuevo producto',
            precio: 1200.5,
            activo: true,
            stock: 0,
        });
        expect(datosGuardados).toHaveLength(1);
        expect(datosGuardados[0].existencias).toContainEqual({
            cooperativa_id: 2,
            producto_id: 6,
            cantidad: 0,
        });
    });

    it('valida el body y rechaza el SKU duplicado dentro de la cooperativa', async () => {
        const campoCooperativa = await solicitar('/api/productos', TOKEN_ADMIN_MIEL, 'POST', {
            cooperativa_id: 1,
            nombre: 'Producto',
            precio: 100,
        });
        const skuDuplicado = await solicitar('/api/productos', TOKEN_ADMIN_MIEL, 'POST', {
            sku: 'MN-001',
            nombre: 'Duplicado',
            precio: 100,
        });
        const precioInvalido = await solicitar('/api/productos', TOKEN_ADMIN_MIEL, 'POST', {
            nombre: 'Precio inválido',
            precio: -1,
        });

        expect(campoCooperativa.estado).toBe(400);
        expect(campoCooperativa.cuerpo).toEqual({ error: 'Cuerpo de producto inválido' });
        expect(skuDuplicado.estado).toBe(409);
        expect(precioInvalido.estado).toBe(400);
    });

    it('modifica productos y permite limpiar el SKU', async () => {
        const respuesta = await solicitar('/api/productos/3', TOKEN_ADMIN_MIEL, 'PATCH', {
            sku: null,
            precio: 7000,
        });

        expect(respuesta.estado).toBe(200);
        expect(respuesta.cuerpo).toMatchObject({
            id: 3,
            cooperativa_id: 2,
            sku: null,
            precio: 7000,
            stock: 12,
        });
    });

    it('rechaza modificaciones a productos de otra cooperativa y no altera sus datos', async () => {
        const original = await solicitar('/api/productos/1', TOKEN_ADMIN_VALLE);
        const modificacion = await solicitar('/api/productos/1', TOKEN_ADMIN_MIEL, 'PATCH', {
            nombre: 'Intento de modificación ajena',
        });
        const posterior = await solicitar('/api/productos/1', TOKEN_ADMIN_VALLE);

        expect(modificacion.estado).toBe(404);
        expect(posterior.cuerpo).toEqual(original.cuerpo);
    });

    it('da de baja sin borrar y permite consultar inactivos a un admin', async () => {
        const baja = await solicitar('/api/productos/3', TOKEN_ADMIN_MIEL, 'DELETE');
        const listaActivos = await solicitar('/api/productos', TOKEN_ADMIN_MIEL);
        const listaCompleta = await solicitar(
            '/api/productos?incluirInactivos=true',
            TOKEN_ADMIN_MIEL,
        );

        expect(baja.estado).toBe(204);
        expect(listaActivos.cuerpo).not.toEqual(
            expect.arrayContaining([expect.objectContaining({ id: 3 })]),
        );
        expect(listaCompleta.cuerpo).toEqual(
            expect.arrayContaining([expect.objectContaining({ id: 3, activo: false })]),
        );
    });
});
