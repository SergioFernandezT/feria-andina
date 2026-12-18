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

beforeEach(async () => {
    servidor = createServer(
        crearAplicacion(SECRETO_PRUEBA, crearRepositoriosMemoria(crearDatosPrueba())),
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
        productos: [
            ...DATOS_BASE.productos.map((item) => ({ ...item })),
            {
                id: 6,
                cooperativa_id: 2,
                sku: 'MN-003',
                nombre: 'Té de hierbas',
                descripcion: 'Infusión regional',
                precio: 100,
                activo: true,
                creado_en: '2026-01-01T00:00:00Z',
            },
        ],
        existencias: DATOS_BASE.existencias.map((item) => ({ ...item })),
        ventas: [
            {
                id: 1,
                cooperativa_id: 2,
                vendedor_id: 6,
                cliente_id: null,
                estado: 'confirmada',
                fecha: '2026-02-01T02:30:00.000Z',
            },
            {
                id: 2,
                cooperativa_id: 2,
                vendedor_id: 6,
                cliente_id: null,
                estado: 'confirmada',
                fecha: '2026-02-15T12:00:00.000Z',
            },
            {
                id: 3,
                cooperativa_id: 2,
                vendedor_id: 6,
                cliente_id: null,
                estado: 'borrador',
                fecha: '2026-02-20T12:00:00.000Z',
            },
            {
                id: 4,
                cooperativa_id: 2,
                vendedor_id: 6,
                cliente_id: null,
                estado: 'anulada',
                fecha: '2026-03-10T12:00:00.000Z',
            },
            {
                id: 5,
                cooperativa_id: 1,
                vendedor_id: 7,
                cliente_id: null,
                estado: 'confirmada',
                fecha: '2026-02-15T12:00:00.000Z',
            },
        ],
        detalle_venta: [
            {
                id: 1,
                cooperativa_id: 2,
                venta_id: 1,
                producto_id: 3,
                cantidad: 2,
                precio_unitario: 6500,
                descuento: 0.1,
                subtotal: 11700,
            },
            {
                id: 2,
                cooperativa_id: 2,
                venta_id: 1,
                producto_id: 4,
                cantidad: 1,
                precio_unitario: 3900,
                descuento: 0,
                subtotal: 3900,
            },
            {
                id: 3,
                cooperativa_id: 2,
                venta_id: 2,
                producto_id: 3,
                cantidad: 1.5,
                precio_unitario: 6500,
                descuento: 0,
                subtotal: 9750,
            },
            {
                id: 7,
                cooperativa_id: 2,
                venta_id: 2,
                producto_id: 6,
                cantidad: 4,
                precio_unitario: 100,
                descuento: 0,
                subtotal: 400,
            },
            {
                id: 4,
                cooperativa_id: 2,
                venta_id: 3,
                producto_id: 3,
                cantidad: 10,
                precio_unitario: 6500,
                descuento: 0,
                subtotal: 65000,
            },
            {
                id: 5,
                cooperativa_id: 2,
                venta_id: 4,
                producto_id: 4,
                cantidad: 10,
                precio_unitario: 3900,
                descuento: 0,
                subtotal: 39000,
            },
            {
                id: 6,
                cooperativa_id: 1,
                venta_id: 5,
                producto_id: 1,
                cantidad: 10,
                precio_unitario: 4200,
                descuento: 0,
                subtotal: 42000,
            },
        ],
        pedidos: [
            {
                id: 1,
                cooperativa_id: 2,
                cliente_id: 1,
                estado: 'entregado',
                creado_en: '2026-03-05T14:00:00.000Z',
                actualizado_en: '2026-03-06T14:00:00.000Z',
            },
            {
                id: 2,
                cooperativa_id: 2,
                cliente_id: 1,
                estado: 'cancelado',
                creado_en: '2026-03-10T14:00:00.000Z',
                actualizado_en: '2026-03-10T15:00:00.000Z',
            },
            {
                id: 3,
                cooperativa_id: 1,
                cliente_id: 1,
                estado: 'recibido',
                creado_en: '2026-03-12T14:00:00.000Z',
                actualizado_en: '2026-03-12T14:00:00.000Z',
            },
        ],
        detalle_pedido: [
            {
                id: 1,
                cooperativa_id: 2,
                pedido_id: 1,
                producto_id: 4,
                nombre_producto: 'Mermelada de frutos rojos',
                cantidad: 3,
                precio_unitario: 3900,
                subtotal: 11700,
            },
            {
                id: 2,
                cooperativa_id: 2,
                pedido_id: 2,
                producto_id: 3,
                nombre_producto: 'Miel de abeja',
                cantidad: 5,
                precio_unitario: 6500,
                subtotal: 32500,
            },
            {
                id: 3,
                cooperativa_id: 1,
                pedido_id: 3,
                producto_id: 1,
                nombre_producto: 'Quinoa real',
                cantidad: 2,
                precio_unitario: 4200,
                subtotal: 8400,
            },
        ],
        movimientos_stock: DATOS_BASE.movimientos_stock.map((item) => ({ ...item })),
    };
}

async function solicitar(
    ruta: string,
    token?: string,
): Promise<{ estado: number; cuerpo: unknown }> {
    const encabezados: Record<string, string> = {};
    if (token) {
        encabezados.authorization = `Bearer ${token}`;
    }

    const respuesta = await fetch(`${urlBase}${ruta}`, { headers: encabezados });
    const texto = await respuesta.text();
    return {
        estado: respuesta.status,
        cuerpo: texto ? (JSON.parse(texto) as unknown) : undefined,
    };
}

describe('API de estadísticas de ventas', () => {
    it('agrega ventas confirmadas por mes y producto, respetando descuentos y meses vacíos', async () => {
        const respuesta = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&producto_id=3',
            TOKEN_ADMIN_MIEL,
        );

        expect(respuesta.estado).toBe(200);
        expect(respuesta.cuerpo).toMatchObject({
            fuente: 'ventas',
            periodo: { desde: '2026-01-01', hasta: '2026-03-31' },
            totales: {
                ingresos: 25750,
                cantidad_ventas: 2,
                unidades_vendidas: 8.5,
                ticket_promedio: 12875,
            },
            por_mes: [
                { mes: '2026-01', ingresos: 15600, unidades_vendidas: 3 },
                { mes: '2026-02', ingresos: 10150, unidades_vendidas: 5.5 },
                { mes: '2026-03', ingresos: 0, unidades_vendidas: 0 },
            ],
            por_producto: [
                {
                    producto_id: 3,
                    nombre: 'Miel de abeja',
                    unidades_vendidas: 3.5,
                    ingresos: 21450,
                    precio_promedio: 6128.57,
                    participacion: 0.833,
                    participacion_unidades: 0.4118,
                },
                {
                    producto_id: 4,
                    nombre: 'Mermelada de frutos rojos',
                    unidades_vendidas: 1,
                    ingresos: 3900,
                    precio_promedio: 3900,
                    participacion: 0.1515,
                    participacion_unidades: 0.1176,
                },
                {
                    producto_id: 6,
                    nombre: 'Té de hierbas',
                    unidades_vendidas: 4,
                    ingresos: 400,
                    precio_promedio: 100,
                    participacion: 0.0155,
                    participacion_unidades: 0.4706,
                },
            ],
            productos_por_mes: [
                {
                    mes: '2026-01',
                    ingresos: 15600,
                    unidades_vendidas: 3,
                    productos: [
                        {
                            producto_id: 3,
                            nombre: 'Miel de abeja',
                            unidades_vendidas: 2,
                            ingresos: 11700,
                            precio_promedio: 5850,
                            participacion_ingresos: 0.75,
                            participacion_unidades: 0.6667,
                        },
                        {
                            producto_id: 4,
                            nombre: 'Mermelada de frutos rojos',
                            unidades_vendidas: 1,
                            ingresos: 3900,
                            precio_promedio: 3900,
                            participacion_ingresos: 0.25,
                            participacion_unidades: 0.3333,
                        },
                    ],
                },
                {
                    mes: '2026-02',
                    ingresos: 10150,
                    unidades_vendidas: 5.5,
                },
                {
                    mes: '2026-03',
                    ingresos: 0,
                    unidades_vendidas: 0,
                    productos: [],
                },
            ],
            producto_seleccionado_por_mes: [
                { mes: '2026-01', ingresos: 11700, unidades_vendidas: 2 },
                { mes: '2026-02', ingresos: 9750, unidades_vendidas: 1.5 },
                { mes: '2026-03', ingresos: 0, unidades_vendidas: 0 },
            ],
        });

        const ordenadasPorUnidades = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&orden_producto=unidades',
            TOKEN_ADMIN_MIEL,
        );
        expect(ordenadasPorUnidades.cuerpo).toMatchObject({
            por_producto: [
                { producto_id: 6 },
                { producto_id: 3 },
                { producto_id: 4 },
            ],
        });
    });

    it('requiere autenticación y restringe las estadísticas al rol admin', async () => {
        const sinSesion = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31',
        );
        const vendedor = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31',
            TOKEN_VENDEDOR,
        );
        const comprador = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31',
            TOKEN_COMPRADOR,
        );

        expect(sinSesion.estado).toBe(401);
        expect(vendedor.estado).toBe(403);
        expect(comprador.estado).toBe(403);
    });

    it('no permite consultar ventas de otra cooperativa ni cambiar el ámbito desde query', async () => {
        const propias = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31',
            TOKEN_ADMIN_VALLE,
        );
        const productoAjeno = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&producto_id=3',
            TOKEN_ADMIN_VALLE,
        );
        const cooperativaSuplantada = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&cooperativa_id=2',
            TOKEN_ADMIN_VALLE,
        );

        expect(propias.estado).toBe(200);
        expect(propias.cuerpo).toMatchObject({
            totales: { ingresos: 42000, cantidad_ventas: 1 },
            por_producto: [{ producto_id: 1, nombre: 'Quinoa real' }],
        });
        expect(JSON.stringify(propias.cuerpo)).not.toContain('Miel de abeja');
        expect(productoAjeno.estado).toBe(404);
        expect(cooperativaSuplantada.estado).toBe(400);
    });

    it('rechaza fechas, rango, producto y parámetros fuera del contrato', async () => {
        const rutasInvalidas = [
            '/api/cooperativa/estadisticas/ventas?hasta=2026-03-31',
            '/api/cooperativa/estadisticas/ventas?desde=2026-02-30&hasta=2026-03-31',
            '/api/cooperativa/estadisticas/ventas?desde=2026-04-01&hasta=2026-03-31',
            '/api/cooperativa/estadisticas/ventas?desde=2021-01-01&hasta=2026-01-01',
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&producto_id=0',
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&limite=10',
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&orden_producto=precio',
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&fuente=todas',
        ];

        for (const ruta of rutasInvalidas) {
            const respuesta = await solicitar(ruta, TOKEN_ADMIN_MIEL);
            expect(respuesta.estado).toBe(400);
            expect(respuesta.cuerpo).toMatchObject({ error: expect.any(String) });
        }
    });

    it('devuelve una serie vacía con ceros si no hubo ventas en el período', async () => {
        const respuesta = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2025-11-01&hasta=2025-12-31',
            TOKEN_ADMIN_MIEL,
        );

        expect(respuesta.estado).toBe(200);
        expect(respuesta.cuerpo).toMatchObject({
            totales: {
                ingresos: 0,
                cantidad_ventas: 0,
                unidades_vendidas: 0,
                ticket_promedio: 0,
            },
            por_mes: [
                { mes: '2025-11', ingresos: 0, unidades_vendidas: 0 },
                { mes: '2025-12', ingresos: 0, unidades_vendidas: 0 },
            ],
            por_producto: [],
        });
    });

    it('permite conmutar entre ventas, pedidos y ambas fuentes respetando aislamiento por cooperativa', async () => {
        const soloPedidos = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&fuente=pedidos',
            TOKEN_ADMIN_MIEL,
        );
        expect(soloPedidos.estado).toBe(200);
        expect(soloPedidos.cuerpo).toMatchObject({
            fuente: 'pedidos',
            totales: {
                ingresos: 11700,
                cantidad_ventas: 1,
                unidades_vendidas: 3,
                ticket_promedio: 11700,
            },
            por_producto: [
                {
                    producto_id: 4,
                    nombre: 'Mermelada de frutos rojos',
                    unidades_vendidas: 3,
                    ingresos: 11700,
                },
            ],
        });
        expect(JSON.stringify(soloPedidos.cuerpo)).not.toContain('Quinoa real');

        const ambas = await solicitar(
            '/api/cooperativa/estadisticas/ventas?desde=2026-01-01&hasta=2026-03-31&fuente=ambas',
            TOKEN_ADMIN_MIEL,
        );
        expect(ambas.estado).toBe(200);
        expect(ambas.cuerpo).toMatchObject({
            fuente: 'ambas',
            totales: {
                ingresos: 37450,
                cantidad_ventas: 3,
                unidades_vendidas: 11.5,
            },
            por_mes: [
                { mes: '2026-01', ingresos: 15600, unidades_vendidas: 3 },
                { mes: '2026-02', ingresos: 10150, unidades_vendidas: 5.5 },
                { mes: '2026-03', ingresos: 11700, unidades_vendidas: 3 },
            ],
        });
    });
});
