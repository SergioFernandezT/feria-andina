import { createServer, type Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { crearTokenAcceso } from '../autenticacion/seguridad';
import { crearAplicacion } from '../aplicacion';
import baseDatos from '../database/db.json';
import type { DatosAplicacion } from '../database/modelos';
import { crearRepositoriosMemoria } from '../database/repositoriosMemoria';

const SECRETO_PRUEBA = 'secreto-de-prueba-para-autenticacion-32-bytes';
const TOKEN_VENDEDOR_MIEL = crearTokenAcceso(4, SECRETO_PRUEBA);
const TOKEN_ADMIN_MIEL = crearTokenAcceso(6, SECRETO_PRUEBA);
const TOKEN_ADMIN_VALLE = crearTokenAcceso(7, SECRETO_PRUEBA);
const TOKEN_COMPRADOR = crearTokenAcceso(5, SECRETO_PRUEBA);
const TOKEN_COMPRADOR_OTRO = crearTokenAcceso(8, SECRETO_PRUEBA);
const DATOS_BASE: DatosAplicacion = baseDatos;

let servidor: Server;
let urlBase: string;
let datosPrueba: DatosAplicacion;
let datosGuardados: DatosAplicacion[];

beforeEach(async () => {
    datosPrueba = crearDatosPrueba();
    datosGuardados = [];
    servidor = createServer(
        crearAplicacion(
            SECRETO_PRUEBA,
            crearRepositoriosMemoria(datosPrueba, async (datos) => {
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

function crearDatosPrueba(stockMiel = 12): DatosAplicacion {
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
            {
                id: 8,
                nombre: 'Otra Compradora',
                email: 'otra-compradora@feria-andina.test',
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
        clientes: [
            ...DATOS_BASE.clientes.map((item) => ({ ...item })),
            {
                id: 2,
                usuario_id: 8,
                telefono: null,
                creado_en: '2026-12-05T00:00:00Z',
            },
        ],
        productos: DATOS_BASE.productos.map((item) => ({ ...item })),
        existencias: DATOS_BASE.existencias.map((item) => ({
            ...item,
            cantidad:
                item.cooperativa_id === 2 && item.producto_id === 3
                    ? stockMiel
                    : item.cantidad,
        })),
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

describe('API de pedidos', () => {
    it('solo expone el catálogo a compradores y lista productos activos de todas las cooperativas', async () => {
        const sinSesion = await solicitar('/api/catalogo');
        const sinPerfil = await solicitar('/api/catalogo', TOKEN_VENDEDOR_MIEL);
        const catalogo = await solicitar('/api/catalogo', TOKEN_COMPRADOR);

        expect(sinSesion.estado).toBe(401);
        expect(sinPerfil.estado).toBe(403);
        expect(catalogo.estado).toBe(200);
        expect(catalogo.cuerpo).toMatchObject([
            { id: 1, cooperativa_id: 1, stock_disponible: 24 },
            { id: 2, cooperativa_id: 1, stock_disponible: 18 },
            { id: 3, cooperativa_id: 2, stock_disponible: 12 },
            { id: 4, cooperativa_id: 2, stock_disponible: 9 },
            { id: 5, cooperativa_id: 3, stock_disponible: 7 },
        ]);
    });

    it('crea el pedido, fija el precio y descuenta stock compartido con productos', async () => {
        const respuesta = await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
            items: [{ producto_id: 3, cantidad: 1.5 }],
        });
        const inventario = await solicitar('/api/productos', TOKEN_VENDEDOR_MIEL);

        expect(respuesta.estado).toBe(201);
        expect(respuesta.cuerpo).toMatchObject({
            id: 1,
            estado: 'recibido',
            cooperativa_id: 2,
            total: 9750,
            items: [
                {
                    producto_id: 3,
                    nombre_producto: 'Miel de abeja',
                    cantidad: 1.5,
                    precio_unitario: 6500,
                    subtotal: 9750,
                },
            ],
        });
        expect(inventario.cuerpo).toMatchObject([
            { id: 3, stock: 10.5 },
            { id: 4, stock: 9 },
        ]);
        expect(datosGuardados).toHaveLength(1);
        expect(datosGuardados[0].detalle_pedido).toHaveLength(1);
        expect(datosGuardados[0].movimientos_stock).toMatchObject([
            { pedido_id: 1, producto_id: 3, tipo: 'pedido', variacion: -1.5 },
        ]);
    });

    it('rechaza cantidades inválidas, campos de autoridad y productos de varias cooperativas', async () => {
        const solicitudes: unknown[] = [
            { items: [] },
            { items: [{ producto_id: 3, cantidad: 0 }] },
            { items: [{ producto_id: 3, cantidad: -1 }] },
            { items: [{ producto_id: 3, cantidad: 0.0001 }] },
            { items: [{ producto_id: 3, cantidad: 1 }, { producto_id: 3, cantidad: 1 }] },
            { cooperativa_id: 2, items: [{ producto_id: 3, cantidad: 1 }] },
        ];

        for (const cuerpo of solicitudes) {
            const respuesta = await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', cuerpo);
            expect(respuesta.estado).toBe(400);
        }

        const variasCooperativas = await solicitar(
            '/api/pedidos',
            TOKEN_COMPRADOR,
            'POST',
            {
                items: [
                    { producto_id: 3, cantidad: 1 },
                    { producto_id: 1, cantidad: 1 },
                ],
            },
        );

        expect(variasCooperativas.estado).toBe(400);
        expect(datosGuardados).toHaveLength(0);
        expect(datosPrueba.existencias.find((item) => item.producto_id === 3)?.cantidad).toBe(12);
    });

    it('rechaza stock insuficiente sin persistir pedido ni movimientos parciales', async () => {
        const respuesta = await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
            items: [
                { producto_id: 3, cantidad: 1 },
                { producto_id: 4, cantidad: 100 },
            ],
        });

        expect(respuesta.estado).toBe(409);
        expect(respuesta.cuerpo).toEqual({
            error: 'Stock insuficiente para confirmar el pedido',
        });
        expect(datosGuardados).toHaveLength(0);
        expect(datosPrueba.pedidos).toHaveLength(0);
        expect(datosPrueba.movimientos_stock).toHaveLength(0);
    });

    it('limita historial, detalle y cancelación al comprador autenticado', async () => {
        const creado = await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
            items: [{ producto_id: 3, cantidad: 2 }],
        });
        const historialAjeno = await solicitar('/api/pedidos', TOKEN_COMPRADOR_OTRO);
        const detalleAjeno = await solicitar('/api/pedidos/1', TOKEN_COMPRADOR_OTRO);
        const cancelacionAjena = await solicitar(
            '/api/pedidos/1/cancelacion',
            TOKEN_COMPRADOR_OTRO,
            'POST',
        );
        const historialPropio = await solicitar('/api/pedidos', TOKEN_COMPRADOR);
        const consultaConCliente = await solicitar(
            '/api/pedidos?cliente_id=2',
            TOKEN_COMPRADOR,
        );

        expect(creado.estado).toBe(201);
        expect(historialAjeno.cuerpo).toEqual([]);
        expect(detalleAjeno.estado).toBe(404);
        expect(cancelacionAjena.estado).toBe(404);
        expect(historialPropio.cuerpo).toMatchObject([{ id: 1, estado: 'recibido' }]);
        expect(consultaConCliente.estado).toBe(400);
    });

    it('cancela una sola vez mientras está recibido y repone stock', async () => {
        await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
            items: [{ producto_id: 3, cantidad: 1.25 }],
        });
        const cancelacion = await solicitar(
            '/api/pedidos/1/cancelacion',
            TOKEN_COMPRADOR,
            'POST',
        );
        const repetida = await solicitar(
            '/api/pedidos/1/cancelacion',
            TOKEN_COMPRADOR,
            'POST',
        );
        const inventario = await solicitar('/api/productos', TOKEN_VENDEDOR_MIEL);

        expect(cancelacion.estado).toBe(200);
        expect(cancelacion.cuerpo).toMatchObject({ estado: 'cancelado' });
        expect(repetida.estado).toBe(409);
        expect(inventario.cuerpo).toMatchObject([
            { id: 3, stock: 12 },
            { id: 4, stock: 9 },
        ]);
        expect(datosGuardados[1].movimientos_stock).toHaveLength(2);
    });

    it('filtra gestión por cooperativa y permite transiciones válidas', async () => {
        await solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
            items: [{ producto_id: 3, cantidad: 1 }],
        });

        const pedidoAjeno = await solicitar('/api/cooperativa/pedidos/1', TOKEN_ADMIN_VALLE);
        const transicionAjena = await solicitar(
            '/api/cooperativa/pedidos/1/estado',
            TOKEN_ADMIN_VALLE,
            'PATCH',
            { estado: 'preparado' },
        );
        const listaMiel = await solicitar('/api/cooperativa/pedidos', TOKEN_ADMIN_MIEL);
        const listaConCooperativa = await solicitar(
            '/api/cooperativa/pedidos?cooperativa_id=2',
            TOKEN_ADMIN_MIEL,
        );
        const salto = await solicitar(
            '/api/cooperativa/pedidos/1/estado',
            TOKEN_VENDEDOR_MIEL,
            'PATCH',
            { estado: 'entregado' },
        );
        const preparar = await solicitar(
            '/api/cooperativa/pedidos/1/estado',
            TOKEN_VENDEDOR_MIEL,
            'PATCH',
            { estado: 'preparado' },
        );
        const entregar = await solicitar(
            '/api/cooperativa/pedidos/1/estado',
            TOKEN_VENDEDOR_MIEL,
            'PATCH',
            { estado: 'entregado' },
        );
        const cancelarEntregado = await solicitar(
            '/api/pedidos/1/cancelacion',
            TOKEN_COMPRADOR,
            'POST',
        );

        expect(pedidoAjeno.estado).toBe(404);
        expect(transicionAjena.estado).toBe(404);
        expect(listaMiel.cuerpo).toMatchObject([{ id: 1, estado: 'recibido' }]);
        expect(listaConCooperativa.estado).toBe(400);
        expect(salto.estado).toBe(409);
        expect(preparar.estado).toBe(200);
        expect(entregar.estado).toBe(200);
        expect(cancelarEntregado.estado).toBe(409);
        expect(datosGuardados[0].existencias.find((item) => item.producto_id === 3)?.cantidad)
            .toBe(11);
    });

    it('serializa confirmaciones concurrentes para no vender más que el stock', async () => {
        const existenciaMiel = datosPrueba.existencias.find(
            (item) => item.cooperativa_id === 2 && item.producto_id === 3,
        );
        if (!existenciaMiel) {
            throw new Error('No se encontró la existencia de miel en los datos de prueba');
        }
        existenciaMiel.cantidad = 1.5;

        const resultados = await Promise.all([
            solicitar('/api/pedidos', TOKEN_COMPRADOR, 'POST', {
                items: [{ producto_id: 3, cantidad: 1 }],
            }),
            solicitar('/api/pedidos', TOKEN_COMPRADOR_OTRO, 'POST', {
                items: [{ producto_id: 3, cantidad: 1 }],
            }),
        ]);
        const inventario = await solicitar('/api/productos', TOKEN_VENDEDOR_MIEL);

        expect(resultados.map((item) => item.estado).sort()).toEqual([201, 409]);
        expect(inventario.cuerpo).toMatchObject([
            { id: 3, stock: 0.5 },
            { id: 4, stock: 9 },
        ]);
        expect(datosGuardados).toHaveLength(1);
        expect(
            datosGuardados[0].existencias.find(
                (item) => item.cooperativa_id === 2 && item.producto_id === 3,
            )?.cantidad,
        ).toBe(0.5);
    });
});
