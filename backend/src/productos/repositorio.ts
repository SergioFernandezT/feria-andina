import type { DatosAplicacion, ProductoDato } from '../database/modelos';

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

export type RepositorioProductos = ReturnType<typeof crearRepositorioProductos>;

type GuardarDatos = (datos: DatosAplicacion) => Promise<void>;

export function crearRepositorioProductos(datos: DatosAplicacion, guardar: GuardarDatos) {
    let estado = datos;
    let colaMutaciones: Promise<void> = Promise.resolve();

    function serializar<T>(mutacion: () => Promise<T>): Promise<T> {
        const resultado = colaMutaciones.then(mutacion);
        colaMutaciones = resultado.then(
            () => undefined,
            () => undefined,
        );
        return resultado;
    }

    function productoConStock(producto: ProductoDato): Producto {
        const existencia = estado.existencias.find(
            (item) =>
                item.producto_id === producto.id &&
                item.cooperativa_id === producto.cooperativa_id,
        );

        return { ...producto, stock: existencia?.cantidad ?? 0 };
    }

    function skuDuplicado(sku: string | null, cooperativaId: number, excluirId?: number): boolean {
        return (
            sku !== null &&
            estado.productos.some(
                (item) =>
                    item.cooperativa_id === cooperativaId &&
                    item.sku === sku &&
                    item.id !== excluirId,
            )
        );
    }

    return {
        listar(cooperativaId: number, incluirInactivos = false): Producto[] {
            return estado.productos
                .filter(
                    (item) =>
                        item.cooperativa_id === cooperativaId &&
                        (incluirInactivos || item.activo),
                )
                .map(productoConStock);
        },

        obtenerPorId(
            productoId: number,
            cooperativaId: number,
            incluirInactivos = false,
        ): Producto | undefined {
            const producto = estado.productos.find(
                (item) =>
                    item.id === productoId &&
                    item.cooperativa_id === cooperativaId &&
                    (incluirInactivos || item.activo),
            );

            return producto ? productoConStock(producto) : undefined;
        },

        crear(cooperativaId: number, nuevo: ProductoNuevo): Promise<ResultadoCrearProducto> {
            return serializar(async () => {
                if (skuDuplicado(nuevo.sku, cooperativaId)) {
                    return { estado: 'sku_duplicado' };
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

                await guardar(siguiente);
                estado = siguiente;

                return { estado: 'creado', producto: productoConStock(producto) };
            });
        },

        modificar(
            productoId: number,
            cooperativaId: number,
            cambios: CambiosProducto,
        ): Promise<ResultadoModificarProducto> {
            return serializar(async () => {
                const productoActual = estado.productos.find(
                    (item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId,
                );
                if (!productoActual) {
                    return { estado: 'no_encontrado' };
                }

                const sku = Object.prototype.hasOwnProperty.call(cambios, 'sku')
                    ? cambios.sku ?? null
                    : productoActual.sku;
                if (skuDuplicado(sku, cooperativaId, productoId)) {
                    return { estado: 'sku_duplicado' };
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

                await guardar(siguiente);
                estado = siguiente;

                return {
                    estado: 'actualizado',
                    producto: productoConStock(productoActualizado),
                };
            });
        },

        darDeBaja(productoId: number, cooperativaId: number): Promise<boolean> {
            return serializar(async () => {
                const productoActual = estado.productos.find(
                    (item) =>
                        item.id === productoId && item.cooperativa_id === cooperativaId,
                );
                if (!productoActual) {
                    return false;
                }

                if (!productoActual.activo) {
                    return true;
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

                await guardar(siguiente);
                estado = siguiente;
                return true;
            });
        },
    };
}
