# Diseño del dashboard de ventas

## Estado y alcance

Esta propuesta define un dashboard de análisis de ventas accesible solo a usuarios con membresía activa de rol `admin`. El contrato backend está en [api-ventas.md](./api-ventas.md); la pantalla frontend aún queda pendiente.

El dashboard usa exclusivamente ventas directas con estado `confirmada`. Excluye borradores y ventas anuladas. Los pedidos de compradores quedan fuera de estos totales, incluso cuando estén entregados, porque `ventas` y `pedidos` tienen ciclos de vida independientes. No se realizará una conversión implícita de pedidos a ventas.

## Navegación y experiencia frontend

- Agregar la sección **Resumen** a la navegación de la cooperativa, junto a **Productos** y **Pedidos**.
- Mostrarla únicamente para `membresiaActiva.rol === "admin"`. La autorización real debe aplicarse también en el backend.
- Mantener la cooperativa y el rol visibles en el encabezado actual.
- Reutilizar la paleta, tarjetas, estados de carga y breakpoints existentes, sin incorporar una biblioteca de gráficos.
- En móvil, apilar los indicadores y gráficos; permitir desplazamiento horizontal solo en tablas que no puedan adaptarse.

### Filtros

- Rango de fechas, con los últimos 12 meses completos como selección inicial.
- Limitar cada consulta a 60 meses calendario, incluyendo los meses de ambos extremos.
- Selección opcional de producto. Al elegirlo, la serie mensual muestra el comportamiento de ese producto.
- El período seleccionado afecta a los indicadores y al ranking.

Las fechas que envía el cliente son días calendario `YYYY-MM-DD`, interpretados en `America/Argentina/Buenos_Aires`; el backend aplica límites inclusivos al día final.

### Contenido

1. **Indicadores**
   - Ingresos netos confirmados: suma de subtotales después de descuentos.
   - Ventas confirmadas: cantidad de comprobantes.
   - Unidades vendidas: suma de cantidades de sus detalles.
   - Ticket promedio: ingresos netos divididos por ventas confirmadas; mostrar cero si el período no tiene ventas.
2. **Tendencia mensual**
   - Barras mensuales de ingresos para el período elegido.
   - Alternativa para visualizar unidades vendidas.
   - Meses sin ventas deben aparecer con valor cero, no desaparecer del eje.
3. **Ventas por producto**
   - Ranking de los 10 productos principales por ingresos, con cambio de criterio a unidades.
   - Mostrar nombre, unidades, ingresos y participación sobre las ventas del período.
   - Seleccionar un producto filtra la tendencia mensual.
4. **Tabla accesible**
   - Ofrecer los mismos valores en formato tabular, con encabezados claros, útil para lectores de pantalla y para consultar importes exactos.

### Estados de interfaz

La vista debe contemplar carga inicial, actualización de filtros, error con reintento, período sin ventas y producto sin ventas en el intervalo. El estado vacío debe explicar que el dashboard solo cuenta ventas confirmadas y no pedidos.

## Propuesta de backend

### Ruta de estadísticas

`GET /api/cooperativa/estadisticas/ventas`

Query propuesta:

- `desde`: fecha inicial `YYYY-MM-DD`, obligatoria.
- `hasta`: fecha final `YYYY-MM-DD`, obligatoria e inclusiva.
- `producto_id`: entero positivo opcional para solicitar el desglose mensual de un producto.
- `orden_producto`: criterio opcional para ordenar el ranking (`ingresos` o `unidades`), por defecto `ingresos`.

El endpoint requiere una membresía activa con rol `admin`. La cooperativa se obtiene del contexto autenticado; no acepta `cooperativa_id` en query ni body. El vendedor recibe `403`.

Respuesta propuesta:

```json
{
  "periodo": {
    "desde": "2026-01-01",
    "hasta": "2026-12-31"
  },
  "totales": {
    "ingresos": 125000.5,
    "cantidad_ventas": 32,
    "unidades_vendidas": 84.5,
    "ticket_promedio": 3906.27
  },
  "por_mes": [
    {
      "mes": "2026-01",
      "ingresos": 8500,
      "unidades_vendidas": 6
    }
  ],
  "por_producto": [
    {
      "producto_id": 12,
      "nombre": "Miel de abeja",
      "unidades_vendidas": 14.5,
      "ingresos": 43500,
      "participacion": 0.348
    }
  ],
  "producto_seleccionado_por_mes": null
}
```

Cuando se envía `producto_id`, `producto_seleccionado_por_mes` contiene la serie mensual de ese producto. Las métricas se agregan en el servidor para evitar descargar todos los detalles de venta al navegador.

Errores propuestos: `400` para fechas, período o producto inválidos; `401` para usuario no autenticado; `403` para rol sin permisos; `404` para producto fuera de la cooperativa; `500` para errores internos, usando `{ "error": "..." }`.

### Regla de cálculo

- Filtrar `ventas.cooperativa_id` por la membresía autenticada y `ventas.estado = 'confirmada'`.
- Filtrar fechas desde el inicio de `desde` hasta antes del día siguiente a `hasta`, usando la zona horaria de negocio.
- Calcular ingresos sumando `detalle_venta.subtotal`; no recalcularlos con el precio actual de `productos`.
- Agrupar por `ventas.fecha` para los totales mensuales.
- Agrupar por `detalle_venta.producto_id` para el ranking. Usar el ID como identidad estable del producto.
- Incluir meses sin movimientos como cero en la respuesta, para mantener una serie continua.
- No unir ni sumar filas de `pedidos` o `detalle_pedido`.

### Brecha de datos actual

`backend/src/database/init.sql` define `ventas` y `detalle_venta`. El endpoint de estadísticas ya consulta estas tablas, pero todavía no existe un flujo de escritura que registre ventas confirmadas desde la aplicación. Por eso, el endpoint puede devolver estadísticas vacías hasta que haya ventas en PostgreSQL.

Para disponer de datos:

1. Si existe un proceso externo que registra ventas confirmadas, documentar su contrato y asegurar que usa estas tablas.
2. Si la aplicación debe registrar las ventas, diseñar e implementar ese flujo como alcance separado o dependiente antes de considerar útil el dashboard.

No usar `pedidos` como sustituto silencioso. Tampoco considerar que el esquema SQL por sí solo implica que existan ventas registradas.

## Integración frontend

La sección **Resumen** está disponible en `frontend/src/App.tsx` solo para admins. La vista usa `frontend/src/features/ventas/ventasApi.ts` para consultar el endpoint, con el token de acceso y filtros tipados. El reducer y middleware de RTK Query están registrados en `frontend/src/app/store.ts`, y su caché se limpia al cerrar sesión.

`frontend/src/features/ventas/VentasDashboard.tsx` implementa filtros de fechas, selección de producto y criterio del ranking, cuatro indicadores, evolución mensual, ranking y tablas accesibles. El período inicial son los últimos 12 meses completos. Los períodos inválidos o mayores a 60 meses no se envían al servidor.

Los errores de API se muestran con opción de reintento y no se presentan como datos vacíos. La respuesta válida sin ventas se explica como “Sin ventas confirmadas en este período”. La tendencia se representa con HTML/CSS y una tabla con los valores exactos; no se agregaron dependencias de gráficos.

## Pruebas y criterios de aceptación

### Backend

- Un admin recibe únicamente agregados de su cooperativa.
- Un vendedor obtiene `403`; una membresía ausente o inválida no puede consultar datos.
- No se permite filtrar o suplantar `cooperativa_id` desde query/body.
- Se excluyen ventas en borrador y anuladas; pedidos entregados no alteran las métricas.
- Los subtotales respetan los descuentos registrados, independientemente de cambios posteriores al precio del producto.
- Fechas inválidas, rango invertido y producto ajeno se responden según el contrato.
- Los meses sin ventas se devuelven en cero y los resultados vacíos conservan la forma del contrato.

### Frontend

- Solo el admin ve la sección **Resumen**.
- Cambiar fechas o producto vuelve a consultar y actualiza indicadores y gráficos.
- Se muestran estados de carga, error con reintento y período vacío.
- Los valores del gráfico están disponibles también en la tabla y los gráficos no dependen solo del color.

## Fuera de alcance

- Incluir pedidos entregados o fusionar pedidos con ventas.
- Convertir pedidos a ventas.
- Registrar ventas desde el dashboard.
- Exportar informes, pronósticos, comparación interanual o desglose por vendedor.
