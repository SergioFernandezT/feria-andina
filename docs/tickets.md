# Backlog del producto · Feria Andina

Historias ordenadas por dependencias e incremento funcional. El estado se infiere del historial de commits hasta el 18 de diciembre de 2026; estos identificadores son referencias para el tablero, no issues ya creados.

## FA-01 · Definir el modelo de datos del negocio

**Prioridad:** P1 · **Estado:** Implementado (`591d742`, `a95352f`)

**Historia:** Como equipo de desarrollo, quiero un modelo relacional para cooperativas, usuarios, membresías, productos, stock, ventas y pedidos, para persistir la operación sin mezclar datos entre cooperativas.

**Criterios de aceptación**

- El esquema define claves primarias y foráneas para las entidades y sus relaciones.
- La membresía relaciona usuario, cooperativa, rol y estado activo.
- Los detalles conservan el precio y los descuentos aplicados en la operación.
- Los movimientos permiten rastrear entradas, ventas y cambios de stock.
- Los datos de prueba respetan las relaciones y restricciones definidas.

## FA-02 · Autenticar usuarios y resolver membresías

**Prioridad:** P1 · **Estado:** Implementado (`66a6e69`, `ca2f1f9`, `cdb4655`)

**Historia:** Como usuario, quiero iniciar sesión y mantener una sesión segura, para comprar o gestionar la cooperativa según mi identidad y mis permisos.

**Criterios de aceptación**

- Un usuario con credenciales válidas puede autenticarse y obtener una sesión.
- Las credenciales se almacenan como hash, nunca como contraseña en texto plano.
- El backend valida la identidad en las rutas protegidas.
- Las rutas internas resuelven cooperativa y rol desde una membresía activa.
- Una membresía inexistente, inactiva o con rol insuficiente no autoriza la operación.

## FA-03 · Administrar el catálogo y el stock

**Prioridad:** P1 · **Estado:** Implementado (`58fcb50`, `97b0144`)

**Historia:** Como administrador o vendedor autorizado, quiero crear, consultar, actualizar y desactivar productos de mi cooperativa, para mantener el catálogo y la disponibilidad al día.

**Criterios de aceptación**

- Un usuario autorizado puede crear, ver, editar y desactivar productos de su cooperativa.
- El precio no puede ser negativo y los campos obligatorios se validan en el servidor.
- Las consultas y escrituras quedan limitadas a la cooperativa de la membresía autenticada.
- No se puede acceder a productos de otra cooperativa cambiando un ID o enviando otro `cooperativa_id`.
- La interfaz muestra errores de validación y confirma el resultado de cada operación.

## FA-04 · Explorar productos y preparar un carrito

**Prioridad:** P1 · **Estado:** Implementado según el historial de frontend y `d9a4723`

**Historia:** Como comprador, quiero explorar productos activos y calcular el importe de los artículos elegidos, para preparar mi compra antes de confirmarla.

**Criterios de aceptación**

- El comprador autenticado puede consultar el catálogo activo con el precio y stock informativo.
- El carrito permite elegir cantidades positivas y muestra el total actualizado.
- El total aplica los descuentos disponibles y se redondea a dos decimales.
- Una cantidad negativa produce el error definido para `calcularTotal`.
- El carrito impide combinar en un mismo pedido productos de cooperativas diferentes.

## FA-05 · Confirmar un pedido con control de stock

**Prioridad:** P1 · **Estado:** Implementado (`1b79cac`, `a70f762`, `6feb339`)

**Historia:** Como comprador, quiero confirmar mi pedido con stock suficiente, para recibir una compra válida de una sola cooperativa.

**Criterios de aceptación**

- El pedido contiene al menos un producto, sin IDs duplicados, con cantidades positivas de hasta tres decimales.
- El backend obtiene el cliente de la identidad autenticada y determina la cooperativa a partir de los productos.
- El servidor valida que los productos estén activos, pertenezcan a una sola cooperativa y tengan stock suficiente.
- Precio, nombre del producto, subtotal y total se calculan o capturan en el servidor; no se confía en valores enviados por el cliente.
- La creación del pedido, sus detalles, la salida de stock y el movimiento correspondiente son atómicos.
- Si no alcanza el stock de una línea, no se crea el pedido ni se descuenta parcialmente el inventario.

## FA-06 · Consultar y gestionar el ciclo de vida de pedidos

**Prioridad:** P1 · **Estado:** Implementado (`d622c5a`, `0e6131f`)

**Historia:** Como comprador o integrante de una cooperativa, quiero consultar el estado de mis pedidos o de los pedidos de mi cooperativa, para hacer seguimiento hasta su entrega.

**Criterios de aceptación**

- El comprador solo consulta sus propios pedidos y puede cancelar uno que siga en estado `recibido`.
- La cooperativa solo consulta y gestiona pedidos asociados a su membresía activa.
- Admins y vendedores pueden avanzar pedidos de `recibido` a `preparado` y de `preparado` a `entregado`, sin saltos ni retrocesos.
- Cancelar un pedido permitido repone el stock y registra el movimiento compensatorio en una sola operación.
- No se puede cancelar un pedido preparado, entregado o ya cancelado; repetir una cancelación no repone stock nuevamente.
- La interfaz permite filtrar pedidos por estado y refleja las transiciones válidas.

## FA-07 · Consultar estadísticas de ventas

**Prioridad:** P2 · **Estado:** Implementado (`57ec1da`, `cb928a9`, `1ff8eba`)

**Historia:** Como administrador de una cooperativa, quiero consultar ingresos, operaciones, unidades y tendencias por período, para entender el rendimiento comercial.

**Criterios de aceptación**

- Solo un administrador con membresía activa puede consultar las estadísticas de su cooperativa.
- El período de fechas se valida y los meses sin actividad se presentan con valores cero.
- Los ingresos usan los subtotales históricos, incluidos los descuentos; no se recalculan con precios actuales.
- La fuente distingue ventas confirmadas de pedidos no cancelados y permite la vista consolidada sin duplicar operaciones.
- El dashboard muestra indicadores, evolución mensual y productos ordenables por ingresos o unidades.
- Los estados de carga, error y período vacío son comprensibles; los errores no se presentan como resultados vacíos.

## FA-08 · Analizar el mix de productos y apoyar decisiones

**Prioridad:** P2 · **Estado:** Implementado (`88517c3`)

**Historia:** Como administrador, quiero comparar la participación de productos en ingresos y unidades y recibir señales de desempeño, para decidir dónde enfocar acciones comerciales.

**Criterios de aceptación**

- Puedo alternar entre ventas, pedidos y consolidado, y las métricas reflejan la fuente seleccionada.
- El análisis muestra participación por ingresos y por unidades, con valores consultables además de la representación gráfica.
- Puedo inspeccionar un mes del período, ordenar el detalle y filtrar la tendencia por producto.
- Se identifican productos sin ventas y diferencias relevantes entre volumen vendido e ingresos aportados.
- La serie temporal conserva los meses sin actividad y presenta sus valores como cero.

## FA-09 · Integrar vistas según el rol y mejorar filtros de compra

**Prioridad:** P2 · **Estado:** Implementado (`d9a4723`)

**Historia:** Como usuario autenticado, quiero ver navegación y controles acordes con mi rol y filtrar los productos disponibles al preparar un pedido, para encontrar rápidamente las acciones que puedo realizar.

**Criterios de aceptación**

- La navegación presenta las vistas de comprador o de cooperativa según la identidad y membresía.
- Las acciones de administración y análisis no se exponen a usuarios sin el rol requerido; el backend conserva la autorización aunque se invoque directamente.
- Los filtros de productos permiten acotar el catálogo mostrado y se reflejan correctamente en la lista de pedidos.
- Al cambiar de sesión o cerrar sesión no quedan visibles datos de la sesión anterior.
- La interfaz se mantiene utilizable en pantallas pequeñas y comunica errores y resultados al usuario.

