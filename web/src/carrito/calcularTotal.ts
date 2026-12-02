export interface ItemCarrito {
  precio: number;
  cantidad: number;
  descuento?: number;
}

export function calcularTotal(items: ItemCarrito[]): number {
  let total = 0;

  for (const item of items) {
    if (item.cantidad < 0) {
      throw new Error("Cantidad inválida");
    }

    total += item.precio * item.cantidad * (1 - (item.descuento ?? 0));
  }

  const ajuste = Math.sign(total) * Number.EPSILON;
  return Math.round((total + ajuste) * 100) / 100;
}
