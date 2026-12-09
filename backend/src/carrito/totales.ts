export interface ItemCarrito {
    precio: number;
    cantidad: number;
    descuento?: number;
}

function calcularPrecioConDescuento(precio: number, descuento = 0): number {
    return precio * (1 - descuento);
}

export function calcularTotal(items: ItemCarrito[]): number {
    const total = items.reduce((acumulado, item) => {
        if (item.cantidad < 0) {
            throw new Error("Cantidad inválida");
        }

        return acumulado + calcularPrecioConDescuento(item.precio, item.descuento) * item.cantidad;
    }, 0);

    return Math.round((total + Number.EPSILON) * 100) / 100;
}
