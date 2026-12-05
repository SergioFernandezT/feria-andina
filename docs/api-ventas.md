# API de estadísticas de ventas

## Consultar estadísticas

`GET /api/cooperativa/estadisticas/ventas`

Requiere `Authorization: Bearer <accessToken>` y una membresía activa con rol `admin`. La cooperativa se obtiene de esa membresía. Un vendedor recibe `403`; no se acepta `cooperativa_id` en query.

Query obligatoria:

- `desde`: fecha inicial `YYYY-MM-DD`.
- `hasta`: fecha final `YYYY-MM-DD`, inclusiva.

Query opcional:

- `producto_id`: entero positivo de un producto perteneciente a la cooperativa autenticada. Si se informa, se agrega `producto_seleccionado_por_mes`.
- `orden_producto`: `ingresos` o `unidades`; por defecto `ingresos`.

El período puede abarcar hasta 60 meses calendario, incluyendo los meses de ambos extremos. Las fechas se interpretan en la zona horaria `America/Argentina/Buenos_Aires`. Fechas inválidas, rango invertido, período mayor al permitido, parámetros repetidos o parámetros desconocidos responden `400`.

Las estadísticas consideran únicamente filas `ventas.estado = 'confirmada'`. Borradores y ventas anuladas quedan excluidos. Los pedidos no se consideran ventas. Los ingresos suman `detalle_venta.subtotal`, sin recalcular el precio vigente del producto.

Respuesta `200`:

```json
{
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
      "participacion": 0.8462
    }
  ],
  "producto_seleccionado_por_mes": null
}
```

`por_producto` contiene hasta 10 productos. Por defecto se ordena por ingresos descendentes, luego unidades descendentes e ID ascendente. Con `orden_producto=unidades`, se ordena por unidades descendentes, luego ingresos descendentes e ID ascendente. `participacion` es una proporción entre `0` y `1`. Los meses sin ventas se incluyen con ceros. `producto_seleccionado_por_mes` es `null` cuando no se envía `producto_id`; cuando se envía, contiene la serie mensual del producto, incluso si todos sus valores son cero.

`cantidad_ventas` cuenta comprobantes confirmados, aunque una venta no tenga detalles. `ticket_promedio` es `ingresos / cantidad_ventas`, redondeado a dos decimales; si no hay ventas confirmadas es `0`.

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

- Toda consulta filtra `ventas.cooperativa_id` por el contexto autenticado.
- Los joins entre ventas y detalles filtran también por `cooperativa_id`.
- La validación de `producto_id` verifica su pertenencia a la cooperativa antes de responder estadísticas.
- Probar que un admin de una cooperativa no puede recibir estadísticas ni seleccionar productos de otra; intentar además `?cooperativa_id=...` debe responder `400`.
- Probar acceso de vendedor, períodos inválidos, estados de venta excluidos, descuentos, meses sin ventas y una serie vacía.
