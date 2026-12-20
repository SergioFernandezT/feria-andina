import baseDatos from '../database/db.json';

export interface Producto {
    id: number;
    cooperativa_id: number;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: number;
    activo: boolean;
    creado_en: string;
    stock: number;
}

export function obtenerProductoPorId(productoId: number): Producto | undefined {
    const producto = baseDatos.productos.find((item) => item.id === productoId);

    if (!producto) {
        return undefined;
    }

    const existencia = baseDatos.existencias.find(
        (item) => item.producto_id === producto.id && item.cooperativa_id === producto.cooperativa_id,
    );

    return {
        ...producto,
        stock: existencia?.cantidad ?? 0,
    };
}
