# Feria Andina

Feria Andina es una aplicación para que cooperativas gestionen productos, stock y ventas. La pila es React, TypeScript y Redux Toolkit en el frontend, y Node, Express y PostgreSQL en el backend. El diseño contempla aislar los datos por cooperativa. Los usuarios internos se vinculan a cooperativas mediante membresías con rol de admin o vendedor. Los compradores tienen una cuenta de usuario y un perfil de cliente independiente; una venta puede vincularse opcionalmente con ese perfil.

## Pedidos de compra

El comprador podrá consultar los productos activos de todas las cooperativas y armar un carrito temporal en el frontend. Cada pedido incluirá productos de una sola cooperativa; un producto de otra cooperativa no se puede agregar al mismo pedido. El carrito no se persiste antes de confirmar.

Al confirmar, el servidor obtiene el cliente desde la identidad autenticada y valida que todos los productos estén activos, pertenezcan a la misma cooperativa y tengan existencias suficientes. Las cantidades deben ser positivas y admitir hasta tres decimales, de acuerdo con la precisión del stock. El servidor toma el precio vigente del catálogo y lo guarda como precio unitario del detalle; no confía en precios, subtotales, cliente ni cooperativa enviados por el frontend.

La confirmación descuenta el stock en la misma operación que crea el pedido y sus detalles. Si cualquier producto no tiene cantidad suficiente al momento de confirmar, la operación completa falla sin crear el pedido ni descontar parcialmente el stock. El stock debe validarse otra vez en el backend aunque la interfaz limite la cantidad según la disponibilidad mostrada. En PostgreSQL, la operación se ejecuta en una transacción con bloqueos de fila para coordinar confirmaciones concurrentes.

El pedido es independiente de `ventas`: el comprador confirma el pedido en estado `recibido` y la cooperativa lo avanza por `preparado` y `entregado`, sin saltar estados. Admins y vendedores pueden consultar y gestionar pedidos únicamente dentro de su cooperativa activa. El comprador solo puede consultar sus propios pedidos y puede cancelar uno mientras siga `recibido`; `cancelado` es un estado terminal que repone el stock y registra el movimiento compensatorio. No se puede cancelar un pedido preparado o entregado.

El modelo relacional define `pedidos` y `detalle_pedido`, con cooperativa, cliente, estado, producto, nombre del producto capturado, cantidad y precio unitario confirmado. `movimientos_stock` puede referenciar detalles de venta o de pedido, registrando salida al confirmar y reposición al cancelar. El pedido permanece separado de `ventas`: una venta exige un `vendedor_id`, mientras que un pedido se origina en la cuenta del comprador.

El contrato de endpoints está documentado en [api-pedidos.md](./api-pedidos.md). Las rutas backend usan PostgreSQL para autenticación, productos y pedidos; las operaciones de stock se ejecutan en transacciones. La configuración de conexión y preparación manual del esquema se describe en [postgresql.md](./postgresql.md). El diseño de las vistas frontend de compra y gestión está en [diseno-front-pedidos.md](./diseno-front-pedidos.md); su implementación queda pendiente. Pagos, envíos, pedidos con productos de varias cooperativas y carritos persistentes quedan fuera de esta funcionalidad.

El DER del modelo de negocio está en [diagrama-der.md](./diagrama-der.md).