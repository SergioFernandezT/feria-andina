export interface CooperativaDato {
    id: number;
    nombre: string;
    creada_en: string;
}

export interface UsuarioDato {
    id: number;
    nombre: string;
    email: string;
    activo: boolean;
    creado_en: string;
}

export interface CredencialDato {
    usuario_id: number;
    hash_contrasena: string;
}

export interface MembresiaDato {
    cooperativa_id: number;
    usuario_id: number;
    rol: string;
    activo: boolean;
}

export interface ClienteDato {
    id: number;
    usuario_id: number;
    telefono: string | null;
    creado_en: string;
}

export interface ProductoDato {
    id: number;
    cooperativa_id: number;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: number;
    activo: boolean;
    creado_en: string;
}

export type EstadoVenta = 'borrador' | 'confirmada' | 'anulada';

export interface VentaDato {
    id: number;
    cooperativa_id: number;
    vendedor_id: number;
    cliente_id: number | null;
    estado: EstadoVenta;
    fecha: string;
}

export interface DetalleVentaDato {
    id: number;
    cooperativa_id: number;
    venta_id: number;
    producto_id: number;
    cantidad: number;
    precio_unitario: number;
    descuento: number;
    subtotal: number;
}

export interface ExistenciaDato {
    cooperativa_id: number;
    producto_id: number;
    cantidad: number;
}

export type EstadoPedido = 'recibido' | 'preparado' | 'entregado' | 'cancelado';

export interface PedidoDato {
    id: number;
    cooperativa_id: number;
    cliente_id: number;
    estado: EstadoPedido;
    creado_en: string;
    actualizado_en: string;
}

export interface DetallePedidoDato {
    id: number;
    cooperativa_id: number;
    pedido_id: number;
    producto_id: number;
    nombre_producto: string;
    cantidad: number;
    precio_unitario: number;
    subtotal: number;
}

export type TipoMovimientoStock =
    | 'entrada'
    | 'venta'
    | 'devolucion'
    | 'ajuste'
    | 'pedido'
    | 'cancelacion_pedido';

export interface MovimientoStockDato {
    id: number;
    cooperativa_id: number;
    producto_id: number;
    venta_id: number | null;
    pedido_id: number | null;
    tipo: TipoMovimientoStock;
    variacion: number;
    creado_en: string;
}

export interface DatosAplicacion {
    cooperativas: CooperativaDato[];
    usuarios: UsuarioDato[];
    cooperativa_usuarios: MembresiaDato[];
    credenciales_usuario: CredencialDato[];
    clientes: ClienteDato[];
    productos: ProductoDato[];
    ventas?: VentaDato[];
    detalle_venta?: DetalleVentaDato[];
    existencias: ExistenciaDato[];
    pedidos: PedidoDato[];
    detalle_pedido: DetallePedidoDato[];
    movimientos_stock: MovimientoStockDato[];
}
