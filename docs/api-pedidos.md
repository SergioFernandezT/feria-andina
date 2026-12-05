# API de pedidos

> Implementado en el backend sobre el almacenamiento JSON provisional. `init.sql` documenta el modelo relacional; PostgreSQL aún no está conectado.

Todas las rutas requieren `Authorization: Bearer <accessToken>`. La API separa la identidad del comprador de la membresía interna de cooperativa:

- Las rutas de comprador requieren un usuario autenticado asociado a un registro en `clientes`. La API obtiene `cliente_id` a partir del usuario del token.
- Las rutas de gestión requieren una membresía activa única. La API obtiene `cooperativa_id` y `rol` de esa membresía; `admin` y `vendedor` pueden gestionar pedidos de su cooperativa.
- No se aceptan `cliente_id`, `cooperativa_id`, precios ni subtotales del cliente como autoridad en body o query. En la creación, la cooperativa se determina por los productos solicitados.
- Una consulta fuera del ámbito del comprador o de la cooperativa debe responder `404`, igual que un recurso inexistente, para no revelar pedidos ajenos.

## Consultar catálogo

`GET /api/catalogo`

Requiere identidad de comprador. Devuelve todos los productos activos de todas las cooperativas, incluso los que tengan stock cero. No acepta un filtro `cooperativa_id`; la respuesta identifica la cooperativa de cada producto para que el comprador arme un pedido de una sola cooperativa.

Respuesta `200`:

```json
[
  {
    "id": 3,
    "cooperativa_id": 2,
    "cooperativa_nombre": "Cooperativa Miel del Norte",
    "sku": "MN-001",
    "nombre": "Miel de abeja",
    "descripcion": "Frasco de 500 g",
    "precio": 6500,
    "stock_disponible": 12
  }
]
```

`stock_disponible` es informativo y puede cambiar antes de confirmar. El endpoint de creación vuelve a validar el stock.

## Confirmar pedido

`POST /api/pedidos`

Requiere identidad de comprador. La solicitud confirma el pedido directamente; no crea ni persiste un carrito en borrador.

Body:

```json
{
  "items": [
    { "producto_id": 3, "cantidad": 1.5 }
  ]
}
```

`items` debe contener al menos un producto, sin IDs repetidos. `producto_id` debe ser un entero positivo y `cantidad` un número finito positivo, representable como `numeric(12,3)`, con un máximo de tres decimales. No se aceptan `cliente_id`, `cooperativa_id`, `precio`, `precio_unitario`, `descuento` ni `subtotal`.

La API valida que todos los productos existan, estén activos, pertenezcan a la misma cooperativa y tengan stock suficiente. El nombre del producto y el precio unitario se capturan desde el catálogo al confirmar y se guardan como snapshots para conservar el detalle histórico. Los subtotales se redondean a dos decimales y el total se calcula en el servidor.

La creación del pedido, los detalles, el descuento de existencias y el movimiento de stock deben ser atómicos. Si cualquier producto no tiene stock suficiente, no se escribe ninguna parte del pedido y no se modifica ninguna existencia.

Respuesta `201`:

```json
{
  "id": 18,
  "cooperativa_id": 2,
  "cooperativa_nombre": "Cooperativa Miel del Norte",
  "estado": "recibido",
  "creado_en": "2026-12-05T12:00:00.000Z",
  "total": 9750,
  "items": [
    {
      "producto_id": 3,
      "nombre_producto": "Miel de abeja",
      "cantidad": 1.5,
      "precio_unitario": 6500,
      "subtotal": 9750
    }
  ]
}
```

Si los productos pertenecen a distintas cooperativas, se responde `400`. Un producto inexistente o inactivo responde `404`; stock insuficiente responde `409`.

## Listar pedidos propios

`GET /api/pedidos`

Requiere identidad de comprador. Devuelve únicamente pedidos cuyo `cliente_id` corresponde al usuario autenticado, ordenados del más reciente al más antiguo.

Respuesta `200`: lista de resúmenes con `id`, `estado`, `cooperativa_id`, `cooperativa_nombre`, `creado_en` y `total`. No acepta un filtro `cliente_id`.

## Consultar pedido propio

`GET /api/pedidos/:pedidoId`

Requiere identidad de comprador. Devuelve el pedido con sus detalles solo si pertenece al comprador autenticado. Un ID inexistente o ajeno responde `404`.

Respuesta `200`: mismo formato detallado que la creación.

## Cancelar pedido propio

`POST /api/pedidos/:pedidoId/cancelacion`

Requiere identidad de comprador. No recibe body. Solo permite cancelar un pedido propio en estado `recibido`. La operación cambia el estado a `cancelado`, repone las existencias de sus líneas y registra los movimientos compensatorios de forma atómica.

Respuesta `200`: pedido actualizado con `estado: "cancelado"`.

Un ID inexistente o ajeno responde `404`. Un pedido en estado `preparado`, `entregado` o `cancelado` responde `409`; una repetición no debe reponer stock nuevamente.

## Listar pedidos de la cooperativa

`GET /api/cooperativa/pedidos`

Requiere membresía activa con rol `admin` o `vendedor`. Devuelve únicamente pedidos de la cooperativa resuelta desde esa membresía, del más reciente al más antiguo.

Query opcional:

- `estado`: uno de `recibido`, `preparado`, `entregado` o `cancelado`.

No acepta `cooperativa_id`. Un filtro `estado` inválido responde `400`.

Respuesta `200`: lista de resúmenes con `id`, `estado`, `cliente_nombre`, `creado_en` y `total`.

## Consultar pedido de la cooperativa

`GET /api/cooperativa/pedidos/:pedidoId`

Requiere membresía activa con rol `admin` o `vendedor`. Devuelve el detalle solo si `pedido.cooperativa_id` coincide con la cooperativa de la membresía. Un ID inexistente o de otra cooperativa responde `404`.

Respuesta `200`: detalle del pedido, incluyendo las líneas y el nombre del comprador necesario para gestionarlo.

## Avanzar estado del pedido

`PATCH /api/cooperativa/pedidos/:pedidoId/estado`

Requiere membresía activa con rol `admin` o `vendedor`, de la misma cooperativa del pedido.

Body:

```json
{
  "estado": "preparado"
}
```

Solo se aceptan estas transiciones:

- `recibido` → `preparado`
- `preparado` → `entregado`

No se permite saltar estados, retroceder ni usar esta ruta para cancelar. Avanzar el pedido no modifica el stock, que ya se descontó al confirmar.

Respuesta `200`: pedido actualizado. Estado inválido en el body responde `400`; transición no permitida responde `409`; pedido inexistente o de otra cooperativa responde `404`.

## Errores comunes

Los errores usan `{ "error": "..." }`.

| Código | Uso |
| --- | --- |
| `400` | Body, cantidad, estado o filtro inválido; productos de varias cooperativas en un pedido |
| `401` | Falta autenticación o el token no es válido |
| `403` | La cuenta no tiene perfil de comprador o membresía/rol requerido |
| `404` | Producto no disponible o pedido inexistente/fuera del ámbito autorizado |
| `409` | Stock insuficiente, transición inválida o pedido no cancelable |
| `500` | Error interno no esperado |

## Garantías y pruebas requeridas

- En PostgreSQL, confirmar pedido y cancelar deben ejecutarse en una transacción. Bloquear las filas de existencias en orden estable, validar todas las cantidades y solo entonces escribir pedido, detalles, movimientos y existencias.
- En el almacenamiento JSON provisional, serializar la mutación completa dentro de una única instancia para que dos confirmaciones concurrentes no consuman el mismo stock. Varias instancias requieren persistencia transaccional compartida, como PostgreSQL.
- Probar que el comprador A no puede consultar ni cancelar pedidos del comprador B.
- Probar que un usuario de la cooperativa A no puede listar, consultar ni cambiar el estado de pedidos de la cooperativa B, incluso si intenta enviar IDs de cooperativa en body o query.
- Probar que una solicitud con productos de varias cooperativas no crea pedido ni cambia stock.
- Probar que dos confirmaciones concurrentes por las últimas existencias no dejan stock negativo: una puede confirmar y la otra debe recibir `409`.
- Probar cantidad cero, negativa, no numérica y con más de tres decimales; también que cancelar dos veces no repone stock dos veces.
