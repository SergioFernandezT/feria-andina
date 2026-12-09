import type { Pool } from 'pg';
import {
    convertirNumeroDecimal,
    convertirNumeroSeguro,
    ejecutarTransaccion,
} from '../database/postgres';
import type {
    CambiosProducto,
    Producto,
    RepositorioProductos,
    ResultadoCrearProducto,
    ResultadoModificarProducto,
} from './repositorio';

interface ProductoRow {
    id: string;
    cooperativa_id: string;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: string;
    activo: boolean;
    creado_en: Date | string;
    stock: string;
}

const CAMPOS_ACTUALIZABLES: readonly [keyof CambiosProducto, string][] = [
    ['sku', 'sku'],
    ['nombre', 'nombre'],
    ['descripcion', 'descripcion'],
    ['precio', 'precio'],
    ['activo', 'activo'],
];

export function crearRepositorioProductosPostgres(pool: Pool): RepositorioProductos {
    async function consultarProducto(
        productoId: number,
        cooperativaId: number,
        incluirInactivos: boolean,
    ): Promise<Producto | undefined> {
        const resultado = await pool.query<ProductoRow>(
            `SELECT p.id, p.cooperativa_id, p.sku, p.nombre, p.descripcion,
                    p.precio::text AS precio, p.activo, p.creado_en,
                    COALESCE(e.cantidad, 0)::text AS stock
             FROM productos p
             LEFT JOIN existencias e
               ON e.cooperativa_id = p.cooperativa_id
              AND e.producto_id = p.id
             WHERE p.id = $1 AND p.cooperativa_id = $2
               AND ($3::boolean OR p.activo = true)`,
            [productoId, cooperativaId, incluirInactivos],
        );
        const fila = resultado.rows[0];
        return fila ? mapearProducto(fila) : undefined;
    }

    return {
        async listar(cooperativaId, incluirInactivos = false): Promise<Producto[]> {
            const resultado = await pool.query<ProductoRow>(
                `SELECT p.id, p.cooperativa_id, p.sku, p.nombre, p.descripcion,
                        p.precio::text AS precio, p.activo, p.creado_en,
                        COALESCE(e.cantidad, 0)::text AS stock
                 FROM productos p
                 LEFT JOIN existencias e
                   ON e.cooperativa_id = p.cooperativa_id
                  AND e.producto_id = p.id
                 WHERE p.cooperativa_id = $1
                   AND ($2::boolean OR p.activo = true)
                 ORDER BY p.id`,
                [cooperativaId, incluirInactivos],
            );
            return resultado.rows.map(mapearProducto);
        },

        obtenerPorId(productoId, cooperativaId, incluirInactivos = false) {
            return consultarProducto(productoId, cooperativaId, incluirInactivos);
        },

        async crear(cooperativaId, nuevo): Promise<ResultadoCrearProducto> {
            try {
                return await ejecutarTransaccion(pool, async (cliente) => {
                    const insertado = await cliente.query<ProductoRow>(
                        `INSERT INTO productos
                            (cooperativa_id, sku, nombre, descripcion, precio)
                         VALUES ($1, $2, $3, $4, $5)
                         RETURNING id, cooperativa_id, sku, nombre, descripcion,
                                   precio::text AS precio, activo, creado_en,
                                   '0'::text AS stock`,
                        [
                            cooperativaId,
                            nuevo.sku,
                            nuevo.nombre,
                            nuevo.descripcion,
                            nuevo.precio,
                        ],
                    );
                    const fila = insertado.rows[0];
                    if (!fila) {
                        throw new Error('PostgreSQL no devolvió el producto creado');
                    }

                    await cliente.query(
                        `INSERT INTO existencias (cooperativa_id, producto_id, cantidad)
                         VALUES ($1, $2, 0)`,
                        [cooperativaId, convertirNumeroSeguro(fila.id, 'productos.id')],
                    );
                    return { estado: 'creado', producto: mapearProducto(fila) };
                });
            } catch (error) {
                if (esDuplicadoSku(error)) {
                    return { estado: 'sku_duplicado' };
                }
                throw error;
            }
        },

        async modificar(
            productoId,
            cooperativaId,
            cambios,
        ): Promise<ResultadoModificarProducto> {
            const asignaciones: string[] = [];
            const valores: (string | number | boolean | null)[] = [
                productoId,
                cooperativaId,
            ];
            for (const [campo, columna] of CAMPOS_ACTUALIZABLES) {
                if (!Object.prototype.hasOwnProperty.call(cambios, campo)) {
                    continue;
                }

                const valor = cambios[campo];
                if (valor === undefined) {
                    continue;
                }
                valores.push(valor);
                asignaciones.push(`${columna} = $${valores.length}`);
            }

            if (asignaciones.length === 0) {
                throw new Error('No hay campos para modificar el producto');
            }

            try {
                const actualizado = await ejecutarTransaccion(pool, async (cliente) => {
                    const resultado = await cliente.query<{ id: string }>(
                        `UPDATE productos
                         SET ${asignaciones.join(', ')}
                         WHERE id = $1 AND cooperativa_id = $2
                         RETURNING id`,
                        valores,
                    );
                    if (!resultado.rows[0]) {
                        return undefined;
                    }

                    return consultarProductoConCliente(
                        cliente,
                        productoId,
                        cooperativaId,
                    );
                });

                return actualizado
                    ? { estado: 'actualizado', producto: actualizado }
                    : { estado: 'no_encontrado' };
            } catch (error) {
                if (esDuplicadoSku(error)) {
                    return { estado: 'sku_duplicado' };
                }
                throw error;
            }
        },

        async darDeBaja(productoId, cooperativaId): Promise<boolean> {
            const resultado = await pool.query(
                `UPDATE productos
                 SET activo = false
                 WHERE id = $1 AND cooperativa_id = $2`,
                [productoId, cooperativaId],
            );
            return (resultado.rowCount ?? 0) > 0;
        },
    };
}

async function consultarProductoConCliente(
    cliente: import('pg').PoolClient,
    productoId: number,
    cooperativaId: number,
): Promise<Producto> {
    const resultado = await cliente.query<ProductoRow>(
        `SELECT p.id, p.cooperativa_id, p.sku, p.nombre, p.descripcion,
                p.precio::text AS precio, p.activo, p.creado_en,
                COALESCE(e.cantidad, 0)::text AS stock
         FROM productos p
         LEFT JOIN existencias e
           ON e.cooperativa_id = p.cooperativa_id
          AND e.producto_id = p.id
         WHERE p.id = $1 AND p.cooperativa_id = $2`,
        [productoId, cooperativaId],
    );
    const fila = resultado.rows[0];
    if (!fila) {
        throw new Error('No se pudo recuperar el producto actualizado');
    }
    return mapearProducto(fila);
}

function mapearProducto(fila: ProductoRow): Producto {
    const creadoEn =
        fila.creado_en instanceof Date
            ? fila.creado_en.toISOString()
            : new Date(fila.creado_en).toISOString();
    return {
        id: convertirNumeroSeguro(fila.id, 'productos.id'),
        cooperativa_id: convertirNumeroSeguro(
            fila.cooperativa_id,
            'productos.cooperativa_id',
        ),
        sku: fila.sku,
        nombre: fila.nombre,
        descripcion: fila.descripcion,
        precio: convertirNumeroDecimal(fila.precio),
        activo: fila.activo,
        creado_en: creadoEn,
        stock: convertirNumeroDecimal(fila.stock),
    };
}

function esDuplicadoSku(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505' &&
        'constraint' in error &&
        error.constraint === 'productos_cooperativa_id_sku_key'
    );
}
