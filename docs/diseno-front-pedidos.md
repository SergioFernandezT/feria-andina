# Diseño del frontend de pedidos

## Objetivo y alcance

Diseñar las pantallas para que un comprador explore el catálogo, confirme un pedido y consulte/cancele sus pedidos; y para que una cooperativa prepare y entregue los pedidos recibidos. El frontend respeta el contrato de [api-pedidos.md](./api-pedidos.md).

Incluye un carrito temporal en memoria del frontend. No incluye pagos, envíos, carrito persistido, pedidos con productos de varias cooperativas ni conversión de pedidos a ventas.

## Navegación según la sesión

La aplicación actual muestra productos internos cuando `membresiaActiva` existe y una pantalla sin membresía cuando es `null`. El diseño reemplaza esa bifurcación por dos espacios:

- **Membresía activa:** navegación interna `Productos` y `Pedidos`; se mantiene el rol `admin` o `vendedor` y la cooperativa mostrada en el encabezado.
- **Sin membresía activa:** espacio comprador con `Catálogo`, `Carrito` y `Mis pedidos`. El backend confirma si hay perfil de cliente al responder `GET /api/catalogo`; un `403` se presenta como “Tu cuenta todavía no tiene un perfil de comprador”, con opción de volver a intentar cuando se habilite.

La API actual no informa explícitamente `tipoPerfil` en `GET /api/auth/me`. Usar el catálogo como comprobación evita asumir que toda cuenta sin membresía es comprador y no requiere cambiar el contrato de autenticación.

## Recorrido del comprador

```mermaid
flowchart LR
    A[Inicia sesión] --> B[Catálogo]
    B --> C[Agrega productos de una cooperativa]
    C --> D[Revisa carrito y cantidades]
    D -->|Stock válido| E[Confirma pedido]
    E --> F[Pedido recibido]
    F --> G[Mis pedidos y detalle]
    F -->|Aún recibido| H[Cancelar pedido]
    E -->|409: stock insuficiente| I[Actualizar catálogo y ajustar carrito]
    I --> D
```

### Catálogo

- Encabezado “Productos de cooperativas” y búsqueda por nombre, SKU o descripción.
- Tarjetas de producto con nombre, descripción, cooperativa, precio en ARS y stock disponible.
- Control de cantidad con paso `0.001`, mínimo `0.001` y máximo igual al stock mostrado. Stock cero deshabilita el control y la acción de agregar.
- El stock se presenta como informativo: el servidor vuelve a validarlo al confirmar.
- Al agregar el primer producto se fija la cooperativa del carrito. Productos de otra cooperativa no se agregan en silencio; ofrecer “Vaciar carrito y empezar con esta cooperativa” con confirmación, o cancelar.

### Carrito y confirmación

- Panel/página que agrupa líneas de una sola cooperativa, cantidad editable, subtotal estimado y total estimado.
- La estimación usa precio de catálogo; el servidor calcula el importe definitivo. El payload contiene exclusivamente `items: [{ producto_id, cantidad }]`.
- Acción principal “Confirmar pedido” muestra un resumen final y advierte que confirma la compra, sin cobro ni envío en esta etapa.
- Mientras confirma, deshabilitar doble envío y anunciar el progreso con `aria-live`.
- En `201`, vaciar el carrito y mostrar el número, estado `recibido`, cooperativa y total devuelto por el servidor.
- En `409`, conservar el carrito, volver a consultar el catálogo y señalar qué disponibilidad debe revisarse antes de reintentar. No borrar líneas ni afirmar que el pedido se creó.
- En `404`, indicar que uno de los productos ya no está disponible y permitir volver al catálogo.

### Mis pedidos y detalle

- Lista `GET /api/pedidos`, ordenada por fecha descendente; cada fila/tarjeta muestra número, cooperativa, fecha, total y estado.
- El detalle `GET /api/pedidos/:pedidoId` muestra líneas, cantidades, precios confirmados y total.
- Estados visibles con etiqueta y texto, no solo color: `Recibido`, `Preparado`, `Entregado` y `Cancelado`.
- Solo mostrar “Cancelar pedido” cuando esté `recibido`. Pedir confirmación; al éxito actualizar detalle e historial y refrescar catálogo porque el stock fue repuesto.
- Mostrar estados diferenciados de carga, error con reintento y lista vacía con acceso al catálogo.

## Recorrido de la cooperativa

### Bandeja de pedidos

- Nueva sección `Pedidos` junto a `Productos` dentro del espacio autenticado de cooperativa.
- Consultar `GET /api/cooperativa/pedidos`; filtro opcional por estado usando `?estado=...`.
- Listado adaptable en tarjetas para móvil y tabla para escritorio: pedido, comprador, fecha, total, estado y acción “Ver detalle”.
- Pantallas de carga, sin pedidos, error/reintento y filtro sin coincidencias.
- No enviar `cooperativa_id`: el backend la resuelve desde la membresía activa.

### Detalle y avance

- Consultar `GET /api/cooperativa/pedidos/:pedidoId`; mostrar comprador, líneas y total confirmado.
- En `recibido`, ofrecer “Marcar como preparado”; en `preparado`, “Marcar como entregado”. Los estados terminales no ofrecen acciones.
- Usar `PATCH /api/cooperativa/pedidos/:pedidoId/estado` con solo `{ estado }`; el backend vuelve a validar la transición.
- Si responde `409`, conservar la vista y actualizar el detalle para reflejar el estado vigente.
- Admins y vendedores comparten estas acciones, de acuerdo con el contrato actual.

## Estado y conexión con RTK Query

- Añadir `features/pedidos/pedidosApi.ts` para catálogo, creación, historial, detalle, cancelación y bandeja/actualización interna. Enviar `Authorization: Bearer` desde el mismo estado Redux de autenticación que usa productos.
- Definir tags RTK Query para `Catalogo`, `PedidoComprador` y `PedidoCooperativa`; invalidar catálogo tras cancelación y los pedidos afectados tras crear, cancelar o avanzar.
- Añadir un `carritoSlice` en memoria con `cooperativaId` e ítems `{ productoId, cantidad, precioEstimado, nombre }`. El precio/nombre son solo presentación; al confirmar solo se envían ID y cantidad.
- Al cerrar sesión, vaciar el carrito y reiniciar la caché RTK Query, igual que se hace hoy con la API de productos. No persistir el carrito en `localStorage` ni en backend.
- La autorización se mantiene en backend. Ocultar controles según la sesión mejora la UX, pero no sustituye la validación del servidor.

## Integración propuesta

```text
App
├── Sesión sin membresía activa
│   └── Comprador
│       ├── CatalogoComprador
│       ├── CarritoPedido
│       └── MisPedidos
└── Sesión con membresía activa
    └── PanelCooperativa
        ├── Productos (existente)
        └── PedidosCooperativa
            └── DetallePedidoCooperativa
```

Crear los componentes y estilos dentro de `frontend/src/features/pedidos/`, registrar reducers/middleware RTK Query en `frontend/src/app/store.ts` y cambiar la selección de espacio en `frontend/src/App.tsx`. Reutilizar la paleta verde/terracota, tarjetas, estados de carga y mensajes de error del módulo de productos.

## Navegación y alternativas

**Recomendación inicial:** usar navegación interna por pestañas/estado de vista en `App`, sin agregar dependencias. El frontend no tiene React Router y la primera versión puede mostrar detalle con botón “Volver”.

**Alternativa:** agregar React Router si se necesitan enlaces directos a `/pedidos/:id`, historial del navegador o más áreas de la aplicación. Mejora la navegación profunda, pero agrega una dependencia y requiere definir rutas protegidas. La decisión puede revisarse antes de implementar.

## Criterios de aceptación

- El comprador solo puede combinar productos de una cooperativa; cambiarla requiere vaciar el carrito explícitamente.
- No se permite aumentar una cantidad por encima del stock mostrado; un cambio concurrente de stock se maneja con `409` conservando el carrito.
- Confirmar crea el pedido una sola vez y limpia el carrito solo después de recibir `201`.
- El comprador ve exclusivamente su historial y solo puede cancelar pedidos recibidos.
- La cooperativa ve y cambia pedidos de su ámbito; los controles avanzan solo `recibido → preparado → entregado`.
- Las vistas cubren carga, error, reintento, vacío, éxito y actualización concurrente; son navegables por teclado y utilizables en móvil.
