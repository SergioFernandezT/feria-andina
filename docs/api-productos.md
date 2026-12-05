# API de productos

Las rutas usan `Authorization: Bearer <accessToken>`. La cooperativa y el rol se resuelven desde la membresía activa del usuario autenticado; no se aceptan desde el body ni desde la query.

Los vendedores pueden consultar productos activos. Solo los administradores pueden crear, modificar o dar de baja productos. Si el usuario no tiene una única membresía activa, la API responde `403`.

El perfil de autenticación (`GET /api/auth/me`, login y refresh) incluye `membresiaActiva` con `cooperativaId`, `cooperativaNombre` y `rol` (`admin` o `vendedor`). Si no hay una única membresía válida, el valor es `null`. El frontend usa el rol para mostrar controles, pero la API vuelve a comprobar los permisos en cada operación.

## Listar productos

`GET /api/productos`

Devuelve los productos activos de la cooperativa autenticada, incluyendo `stock`.

Los administradores pueden incluir productos inactivos con `?incluirInactivos=true`.

## Consultar producto

`GET /api/productos/:productoId`

Devuelve un producto de la cooperativa autenticada. Un producto inexistente, inactivo para un vendedor o perteneciente a otra cooperativa responde `404`.

## Crear producto

`POST /api/productos`

Body:

```json
{
  "sku": "MN-003",
  "nombre": "Té de hierbas",
  "descripcion": "Mezcla regional",
  "precio": 2500
}
```

`nombre` y `precio` son obligatorios. `sku` y `descripcion` pueden omitirse o ser `null`. El SKU debe ser único dentro de la cooperativa. El stock inicial es cero; los cambios de stock no se realizan desde este endpoint.

Responde `201` con el producto creado y su stock.

## Modificar producto

`PATCH /api/productos/:productoId`

Acepta uno o más de estos campos: `sku`, `nombre`, `descripcion`, `precio` y `activo`. No acepta `cooperativa_id`, `id` ni `stock`. `sku` y `descripcion` pueden ser `null`.

Responde `200` con el producto actualizado.

## Dar de baja

`DELETE /api/productos/:productoId`

Realiza una baja lógica (`activo: false`) para conservar referencias de ventas y stock. Responde `204`.

## Errores

Los errores usan `{ "error": "..." }`. Códigos: `400` para entrada inválida, `401` para autenticación requerida, `403` para membresía o permisos insuficientes, `404` para producto no disponible en la cooperativa autenticada, `409` para SKU duplicado y `500` para errores internos.
