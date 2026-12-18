# Diseño del dashboard de ventas

## Estado y alcance

Esta propuesta define un dashboard de análisis comercial accesible solo a usuarios con membresía activa de rol `admin`. El contrato backend está en [api-ventas.md](./api-ventas.md).

Por defecto el dashboard muestra **ventas directas confirmadas** (`fuente=ventas`), excluyendo borradores y anuladas. Además, incorpora un **conmutador explícito de fuente de datos** para alternar entre:

- **Ventas directas (`ventas`):** comprobantes en `ventas.estado = 'confirmada'`.
- **Pedidos tienda (`pedidos`):** pedidos web no cancelados (`recibido`, `preparado`, `entregado`), sin convertirlos automáticamente en filas de `ventas`.
- **Consolidado (`ambas`):** vista combinada de ambas fuentes para analizar el total comercial de la cooperativa.

## Navegación y experiencia frontend

- Agregar la sección **Resumen** a la navegación de la cooperativa, junto a **Productos** y **Pedidos**.
- Mostrarla únicamente para `membresiaActiva.rol === "admin"`. La autorización real debe aplicarse también en el backend.
- Mantener la cooperativa y el rol visibles en el encabezado actual.
- Reutilizar la paleta, tarjetas, estados de carga y breakpoints existentes, sin incorporar una biblioteca de gráficos.
- En móvil, apilar los indicadores y gráficos; permitir desplazamiento horizontal solo en tablas que no puedan adaptarse.

### Filtros y conmutador

- **Conmutador de fuente (`fuente`):** selector segmentado visible en el encabezado para alternar entre `Ventas directas`, `Pedidos tienda` y `Consolidado`.
- Rango de fechas, con los últimos 12 meses hasta el día actual como selección inicial (con atajos de *Este mes*, *Últimos 3 meses* y *Últimos 12 meses*).
- Limitar cada consulta a 60 meses calendario, incluyendo los meses de ambos extremos.
- Selector de **Mes foco** (un mes puntual del rango o el período completo) para inspeccionar el mix de productos vendidos ese mes; también puede elegirse haciendo clic sobre un mes de la evolución mensual.
- Selección opcional de producto. Al elegirlo, la serie mensual muestra el comportamiento de ese producto.
- El período y la fuente seleccionados afectan indicadores, tortas, matriz de decisión y ranking.

Las fechas que envía el cliente son días calendario `YYYY-MM-DD`, interpretados en `America/Argentina/Buenos_Aires`; el backend aplica límites inclusivos al día final.

### Contenido

1. **Indicadores**
   - Ingresos netos: suma de subtotales después de descuentos (con variación frente al mes anterior cuando hay al menos dos meses).
   - Operaciones/comprobantes: cantidad de ventas o pedidos según la fuente elegida.
   - Unidades vendidas: suma de cantidades de sus detalles.
   - Ticket promedio: ingresos netos divididos por comprobantes; mostrar cero si el período no tiene operaciones.
2. **Panel de decisiones automáticas**
   - Concentración de ingresos (ej. porcentaje aportado por los principales productos).
   - Brecha volumen vs facturación (productos con alto porcentaje de unidades pero bajo porcentaje de ingresos).
   - Productos activos del catálogo sin ventas en el mes foco o período.
3. **Gráficos de torta (SVG nativo)**
   - **Participación en ingresos ($):** gráfico de torta/donut comparando cuánto aporta cada producto a la facturación del mes foco (Top 6 + "Otros").
   - **Participación en cantidad (u.):** gráfico de torta/donut comparando qué porcentaje de las unidades mueve cada producto en el mes foco (Top 6 + "Otros").
   - Leyenda interactiva y sincronizada con la tabla para accesibilidad por teclado y lectores de pantalla.
4. **Tendencia mensual**
   - Barras mensuales de ingresos y unidades para el período elegido; permite seleccionar un mes para actualizar las tortas y decisiones.
   - Meses sin movimientos deben aparecer con valor cero, no desaparecer del eje.
5. **Matriz de decisión por producto**
   - Tabla del mes foco o del período completo con unidades, `% cantidad`, **precio promedio realizado** (`ingresos / unidades`), ingresos, `% ingresos` y clasificación orientativa (*Estrella*, *Alto valor*, *Traccionador*, *Baja rotación*).
   - Permite ordenar por ingresos o unidades y filtrar la tendencia mensual por producto.

### Estados de interfaz

La vista debe contemplar carga inicial, actualización de filtros, error con reintento, período sin ventas y producto sin ventas en el intervalo. El estado vacío debe explicar que el dashboard solo cuenta ventas confirmadas y no pedidos.

## Propuesta de backend

### Ruta de estadísticas

`GET /api/cooperativa/estadisticas/ventas`

Query propuesta:

- `desde`: fecha inicial `YYYY-MM-DD`, obligatoria.
- `hasta`: fecha final `YYYY-MM-DD`, obligatoria e inclusiva.
- `fuente`: `ventas`, `pedidos` o `ambas` (opcional, por defecto `ventas`).
- `producto_id`: entero positivo opcional para solicitar el desglose mensual de un producto.
- `orden_producto`: criterio opcional para ordenar el ranking (`ingresos` o `unidades`), por defecto `ingresos`.

El contrato completo de respuesta (incluyendo `fuente`, `precio_promedio`, `participacion_unidades` y `productos_por_mes`) está documentado en [api-ventas.md](./api-ventas.md).

### Regla de cálculo

- Filtrar `ventas.cooperativa_id` y `pedidos.cooperativa_id` por la membresía autenticada, aplicando `ventas.estado = 'confirmada'` y `pedidos.estado <> 'cancelado'` según la `fuente` solicitada.
- Filtrar fechas desde el inicio de `desde` hasta antes del día siguiente a `hasta`, usando la zona horaria de negocio (`ventas.fecha` para ventas y `pedidos.creado_en` para pedidos).
- Calcular ingresos sumando `detalle_venta.subtotal` y/o `detalle_pedido.subtotal`; no recalcularlos con el precio actual de `productos`.
- Agrupar por mes para `por_mes` y por `(mes, producto_id)` para `productos_por_mes`, manteniendo los meses sin movimientos en cero.
- No mezclar `pedidos` dentro de `fuente=ventas`, ni convertir pedidos en filas de `ventas`.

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

- Convertir automáticamente pedidos en filas de `ventas`.
- Registrar ventas directas desde el dashboard.
- Exportar informes, pronósticos, comparación interanual o desglose por vendedor.
