# API de estadísticas de ventas

## Consultar estadísticas

`GET /api/cooperativa/estadisticas/ventas`

Requiere `Authorization: Bearer <accessToken>` y una membresía activa con rol `admin`. La cooperativa se obtiene de esa membresía. Un vendedor recibe `403`; no se acepta `cooperativa_id` en query.

Query obligatoria:

- `desde`: fecha inicial `YYYY-MM-DD`.
- `hasta`: fecha final `YYYY-MM-DD`, inclusiva.

Query opcional:

- `fuente`: `ventas`, `pedidos` o `ambas`; por defecto `ventas`.
  - `ventas`: considera únicamente filas `ventas.estado = 'confirmada'`, usando `ventas.fecha` y `detalle_venta.subtotal`. Excluye borradores, ventas anuladas y pedidos.
  - `pedidos`: considera únicamente filas `pedidos.estado <> 'cancelado'` (`recibido`, `preparado`, `entregado`), usando `pedidos.creado_en` y `detalle_pedido.subtotal`. Excluye pedidos cancelados y ventas directas.
  - `ambas`: combina ventas confirmadas y pedidos no cancelados de la cooperativa autenticada, consolidando totales, evolución mensual y desglose por producto.
- `producto_id`: entero positivo de un producto perteneciente a la cooperativa autenticada. Si se informa, se agrega `producto_seleccionado_por_mes`.
- `orden_producto`: `ingresos` o `unidades`; por defecto `ingresos`.

El período puede abarcar hasta 60 meses calendario, incluyendo los meses de ambos extremos. Las fechas se interpretan en la zona horaria `America/Argentina/Buenos_Aires`. Fechas inválidas, rango invertido, período mayor al permitido, `fuente` inválida, parámetros repetidos o parámetros desconocidos responden `400`.

Las estadísticas respetan los precios históricos y descuentos guardados en `detalle_venta.subtotal` y `detalle_pedido.subtotal`, sin recalcular el precio vigente del producto.

Respuesta `200`:

```json
{
  "fuente": "ventas",
  "periodo": {
    "desde": "2026-01-01",
    "hasta": "2026-03-31"
  },
  "totales": {
    "ingresos": 25350,
    "cantidad_ventas": 2,
    "unidades_vendidas": 4.5,
    "ticket_promedio": 12675
  },
  "por_mes": [
    { "mes": "2026-01", "ingresos": 15600, "unidades_vendidas": 3 },
    { "mes": "2026-02", "ingresos": 9750, "unidades_vendidas": 1.5 },
    { "mes": "2026-03", "ingresos": 0, "unidades_vendidas": 0 }
  ],
  "por_producto": [
    {
      "producto_id": 3,
      "nombre": "Miel de abeja",
      "unidades_vendidas": 3.5,
      "ingresos": 21450,
      "precio_promedio": 6128.57,
      "participacion": 0.8462,
      "participacion_unidades": 0.7778
    }
  ],
  "productos_por_mes": [
    {
      "mes": "2026-01",
      "ingresos": 15600,
      "unidades_vendidas": 3,
      "productos": [
        {
          "producto_id": 3,
          "nombre": "Miel de abeja",
          "unidades_vendidas": 2,
          "ingresos": 11700,
          "precio_promedio": 5850,
          "participacion_ingresos": 0.75,
          "participacion_unidades": 0.6667
        }
      ]
    },
    { "mes": "2026-02", "ingresos": 9750, "unidades_vendidas": 1.5, "productos": [] },
    { "mes": "2026-03", "ingresos": 0, "unidades_vendidas": 0, "productos": [] }
  ],
  "producto_seleccionado_por_mes": null
}
```

`por_producto` contiene hasta 10 productos del período completo. Por defecto se ordena por ingresos descendentes, luego unidades descendentes e ID ascendente. Con `orden_producto=unidades`, se ordena por unidades descendentes, luego ingresos descendentes e ID ascendente. `participacion` indica la proporción sobre los ingresos totales (`0` a `1`), `participacion_unidades` indica la proporción sobre `unidades_vendidas` (`0` a `1`), y `precio_promedio` es `ingresos / unidades_vendidas` redondeado a dos decimales (`0` si no hay unidades).

`productos_por_mes` incluye cada mes del período en orden cronológico con el detalle completo de productos vendidos en ese mes (sin límite de 10), ordenado según `orden_producto`, con `precio_promedio`, `participacion_ingresos` y `participacion_unidades` calculados sobre los totales de ese mes.

Los meses sin movimientos se incluyen con ceros y `productos: []`. `producto_seleccionado_por_mes` es `null` cuando no se envía `producto_id`; cuando se envía, contiene la serie mensual del producto para la `fuente` elegida, incluso si todos sus valores son cero.

`cantidad_ventas` cuenta los comprobantes incluidos según `fuente` (ventas confirmadas, pedidos no cancelados o la suma de ambos), aunque alguno no tenga detalles. `ticket_promedio` es `ingresos / cantidad_ventas`, redondeado a dos decimales; si no hay comprobantes es `0`.

Respuestas de error:

| Código | Uso |
| --- | --- |
| `400` | Query inválida o rango superior a 60 meses calendario |
| `401` | Falta autenticación o el token no es válido |
| `403` | No hay membresía activa válida o el rol no es `admin` |
| `404` | `producto_id` no pertenece a la cooperativa autenticada |
| `500` | Error interno no esperado |

Los errores usan `{ "error": "..." }`.

## Aislamiento y pruebas

- Toda consulta filtra `ventas.cooperativa_id` y `pedidos.cooperativa_id` por el contexto autenticado.
- Los joins entre encabezados, detalles y productos filtran también por `cooperativa_id`.
- La validación de `producto_id` verifica su pertenencia a la cooperativa antes de responder estadísticas.
- Probar que un admin de una cooperativa no puede recibir estadísticas ni seleccionar productos de otra; intentar además `?cooperativa_id=...` debe responder `400`.
- Probar acceso de vendedor, períodos inválidos, estados excluidos (ventas en borrador/anuladas y pedidos cancelados), conmutador `fuente` (`ventas`, `pedidos`, `ambas`), descuentos, `productos_por_mes`, meses sin movimientos y una serie vacía.
