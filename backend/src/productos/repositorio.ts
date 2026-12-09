import type { DatosAplicacion, ProductoDato } from '../database/modelos';
import type { RepositorioDatos } from '../database/repositorioDatos';

export interface Producto extends ProductoDato {
    stock: number;
}

export interface ProductoNuevo {
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: number;
}

export type CambiosProducto = Partial<ProductoNuevo> & { activo?: boolean };

export type ResultadoCrearProducto =
    | { estado: 'creado'; producto: Producto }
    | { estado: 'sku_duplicado' };

export type ResultadoModificarProducto =
    | { estado: 'actualizado'; producto: Producto }
    | { estado: 'sku_duplicado' }
    | { estado: 'no_encontrado' };

export interface RepositorioProductos {
    listar(cooperativaId: number, incluirInactivos?: boolean): Promise<Producto[]>;
    obtenerPorId(
        productoId: number,
        cooperativaId: number,
        incluirInactivos?: boolean,
    ): Promise<Producto | undefined>;
    crear(cooperativaId: number, nuevo: ProductoNuevo): Promise<ResultadoCrearProducto>;
    modificar(
        productoId: number,
        cooperativaId: number,
        cambios: CambiosProducto,
    ): Promise<ResultadoModificarProducto>;
    darDeBaja(productoId: number, cooperativaId: number): Promise<boolean>;
}

export function crearRepositorioProductos(repositorioDatos: RepositorioDatos) {
    function productoConStock(datos: DatosAplicacion, producto: ProductoDato): Producto {
        const existencia = datos.existencias.find(
            (item) =>
                item.producto_id === producto.id &&
                item.cooperativa_id === producto.cooperativa_id,
        );

        return { ...producto, stock: existencia?.cantidad ?? 0 };
    }

    function skuDuplicado(
        datos: DatosAplicacion,
        sku: string | null,
        cooperativaId: number,
        excluirId?: number,
    ): boolean {
        return (
            sku !== null &&
            datos.productos.some(
                (item) =>
                    item.cooperativa_id === cooperativaId &&
                    item.sku === sku &&
                    item.id !== excluirId,
            )
        );
    }

    return {
        async listar(cooperativaId: number, incluirInactivos = false): Promise<Producto[]> {
            const datos = repositorioDatos.obtener();
            return datos.productos
                .filter(
                    (item) =>
                        item.cooperativa_id === cooperativaId &&
                        (incluirInactivos || item.activo),
                )
                .map((producto) => productoConStock(datos, producto));
        },

        async obtenerPorId(
            productoId: number,
            cooperativaId: number,
            incluirInactivos = false,
        ): Promise<Producto | undefined> {
            const datos = repositorioDatos.obtener();
            const producto = datos.productos.find(
                (item) =>
                    item.id === productoId &&
                    item.cooperativa_id === cooperativaId &&
                    (incluirInactivos || item.activo),
            );

            return producto ? productoConStock(datos, producto) : undefined;
        },

        crear(cooperativaId: number, nuevo: ProductoNuevo): Promise<ResultadoCrearProducto> {
            return repositorioDatos.ejecutar<ResultadoCrearProducto>(async (estado) => {
                if (skuDuplicado(estado, nuevo.sku, cooperativaId)) {
                    return { resultado: { estado: 'sku_duplicado' } };
                }

                const id = Math.max(0, ...estado.productos.map((item) => item.id)) + 1;
                if (!Number.isSafeInteger(id)) {
                    throw new Error('No se pudo generar un ID de producto válido');
                }

                const producto: ProductoDato = {
                    id,
                    cooperativa_id: cooperativaId,
                    ...nuevo,
                    activo: true,
                    creado_en: new Date().toISOString(),
                };
                const siguiente: DatosAplicacion = {
                    ...estado,
                    productos: [...estado.productos, producto],
                    existencias: [
                        ...estado.existencias,
                        { cooperativa_id: cooperativaId, producto_id: id, cantidad: 0 },
                    ],
                };

                return {
                    resultado: {
                        estado: 'creado',
                        producto: productoConStock(siguiente, producto),
                    },
                    datosSiguientes: siguiente,
                };
            });
        },

        modificar(
            productoId: number,
            cooperativaId: number,
            cambios: CambiosProducto,
        ): Promise<ResultadoModificarProducto> {
            return repositorioDatos.ejecutar<ResultadoModificarProducto>(async (estado) => {
                const productoActual = estado.productos.find(
                    (item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId,
                );
                if (!productoActual) {
                    return { resultado: { estado: 'no_encontrado' } };
                }

                const sku = Object.prototype.hasOwnProperty.call(cambios, 'sku')
                    ? cambios.sku ?? null
                    : productoActual.sku;
                if (skuDuplicado(estado, sku, cooperativaId, productoId)) {
                    return { resultado: { estado: 'sku_duplicado' } };
                }

                const productoActualizado: ProductoDato = {
                    ...productoActual,
                    ...cambios,
                };
                const siguiente: DatosAplicacion = {
                    ...estado,
                    productos: estado.productos.map((item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId
                            ? productoActualizado
                            : item,
                    ),
                };

                return {
                    resultado: {
                        estado: 'actualizado',
                        producto: productoConStock(siguiente, productoActualizado),
                    },
                    datosSiguientes: siguiente,
                };
            });
        },

        darDeBaja(productoId: number, cooperativaId: number): Promise<boolean> {
            return repositorioDatos.ejecutar<boolean>(async (estado) => {
                const productoActual = estado.productos.find(
                    (item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId,
                );
                if (!productoActual) {
                    return { resultado: false };
                }

                if (!productoActual.activo) {
                    return { resultado: true };
                }

                const productoActualizado = { ...productoActual, activo: false };
                const siguiente: DatosAplicacion = {
                    ...estado,
                    productos: estado.productos.map((item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId
                            ? productoActualizado
                            : item,
                    ),
                };

                return {
                    resultado: true,
                    datosSiguientes: siguiente,
                };
            });
        },
    };
}
