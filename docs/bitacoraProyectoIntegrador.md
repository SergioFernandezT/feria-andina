# Bitácora del proyecto integrador · Feria Andina

## Alcance y fuentes

Esta bitácora reconstruye la evolución desde el pedido del modelo de datos (5 de diciembre de 2026) hasta el estado representado por los commits del 18 de diciembre. Se contrastaron los prompts conservados de la sesión iniciada con `calcularTotal`, la estructura de [bitacora-m2.md](./bitacora-m2.md), y el historial de Git. Los hashes de contraseñas y otros valores sensibles que aparecieron en prompts no se reproducen aquí.

## Herramientas usadas

- Copilot en VS Code para diseñar, implementar y revisar cambios.
- Git para contrastar la secuencia de cambios persistidos con los pedidos.
- TypeScript, React, Redux Toolkit, Node.js, Express y PostgreSQL, según la arquitectura del proyecto.

## Punto de partida: `calcularTotal`

Antes de diseñar el modelo de Feria Andina, el historial ya registraba el cálculo del carrito y su refactorización:

- `137f02e`: función `calcularTotal` y pruebas iniciales en `web/`.
- `0e65a11`: cálculo y pruebas para el backend.
- `e619611`: extracción de `ItemCarrito` y el cálculo a `backend/src/carrito/totales.ts`, conservando exportaciones compatibles.

La sesión reconstruida continúa desde el pedido del modelo de datos y sigue la evolución del producto hasta los cambios más recientes de pedidos y análisis de ventas.

## Cadena de prompts

### Paso 1 · Modelo de datos y alcance inicial

- **Prompt:** «genera el modelo de datos para una app de ventas de productos de cooperativas con control de stock en postgres sql no guardes nada hasta que lo revise»
- **Prompt:** «guarda este modelo de datos en src/database/init.sql»
- **Qué revisé:** entidades y relaciones para cooperativas, usuarios, membresías, productos, existencias, ventas, detalles y movimientos de stock.
- **Qué quedó y por qué:** primero se presentó el diseño para revisión; después se persistió en `backend/src/database/init.sql`. Los commits `591d742` y `a95352f` reflejan el esquema y los datos iniciales.

### Paso 2 · ABM de productos y contrato del backend

- **Prompt:** «diseña la api de abm de productos, no guardes nada hasta que controle»
- **Prompt:** «genera un contexto de feria andina corto con sus limitaciones sin guardar»
- **Prompt:** «genera el /api/productos/:productoId con su ruta y elementos correspondientes necesario para que sea funcional»
- **Qué revisé:** recursos, rutas y responsabilidades del catálogo, además de las restricciones del dominio.
- **Qué quedó y por qué:** se definieron el contexto y el contrato antes de implementar. Más adelante, `97b0144` registra el ABM de productos y `api-productos.md` documenta su API.

### Paso 3 · Datos provisionales y compra de una cooperativa

- **Prompt:** «genera un json con datos de cooperativas, productos y clientes que respeta el modelo de datos para realizar una lectura estatica de datos provisional hasta 5 ejemplos de productos y 3 cooperativas»
- **Prompt:** «ahora conecta el back a la bd.json provisional»
- **Prompt:** «diseña el proceso de login desde el backend para que un usuario pueda comprar productos de varias cooperativas, no guardes nada»
- **Prompt:** «agrega esto al contexto, pero el usuario solo puede comprar de una cooperativa a la vez, actualiza el modelo de datos tambien y los datos de prueba»
- **Qué revisé:** la estructura del seed frente al modelo y la distinción entre explorar cooperativas y confirmar una compra.
- **Qué quedó y por qué:** se incorporó la regla de que cada pedido pertenece a una sola cooperativa; la pertenencia se determina por los productos solicitados, no por una cooperativa elegida como autoridad en el cliente.

### Paso 4 · Autenticación y continuidad del trabajo

- **Prompt:** «diseña el login»
- **Prompt:** «implementa el login»
- **Prompt:** «ahora conecta el back a la bd.json provisional»
- **Prompt:** «porque eliminaste el login, no borres archivos sin permiso»
- **Prompt:** «que pasa si hago click en los prompts que te di antes, estoy en otro flujo, porque ya no veo los avances»
- **Prompt:** «completa el modulo de autenticacion que se borró»
- **Prompt:** «pasemos a la carpeta frontend diseña el login»
- **Prompt:** «revisa el dotenv, porque el back no levanta»
- **Prompt:** «F:\DEV-Js\Alkemy\testt\feria-andina\backend\src\index.ts:7 — Error: Falta configurar AUTH_JWT_SECRET en el entorno»
- **Qué revisé:** la separación entre identidad del comprador y membresía cooperativa, así como la persistencia de los avances solicitados.
- **Qué quedó y por qué:** se implementó autenticación backend/frontend y gestión de sesiones. Los commits `66a6e69`, `ca2f1f9` y `cdb4655` registran esa evolución. Quedó explícita la instrucción del equipo de no eliminar archivos o módulos sin autorización.

### Paso 5 · Membresías, gestión de productos y pruebas frontend

- **Prompt:** «diseña abm de productos para el back»
- **Prompt:** «explica que falta para la membresia»
- **Prompt:** «diseña el cambio en el modelo de datos»
- **Prompt:** «procede con los cambios y genera un usuario comprador de los datos primero»
- **Prompt:** «implementa el abm de productos en el back»
- **Prompt:** «elimina los modulos del front quotes y counter porque ya no se usan»
- **Prompt:** «controla los test del front que se rompieron, analiza y no generes cambios hasta detectar el error»
- **Prompt:** «diseña la correcion de los test»
- **Prompt:** «procede con los cambios para corregir los tests»
- **Prompt:** «que deberia tener este archivo?»
- **Prompt:** «en el front genera las vistas necesarias para el abm de productos»
- **Qué revisé:** roles y membresías activas, aislamiento por cooperativa, estructura del ABM y pruebas afectadas por retirar módulos que ya no formaban parte del producto.
- **Qué quedó y por qué:** se completó el ABM backend y frontend con acceso ligado a la membresía; los commits `58fcb50` y `97b0144` documentan el trabajo. Se retiraron los módulos de demostración y se corrigieron pruebas relacionadas.

### Paso 6 · Pedidos, stock y persistencia

- **Prompt:** «El comprador arma un pedido y lo confirma; no se puede pedir más que el stock. diseña la siguiente funcionalidad para agregarla al contexto»
- **Prompt:** «diseña los endpoint que faltan en el back»
- **Prompt:** «implementa los pedidos en el back»
- **Prompt:** «genera en doc un diagrama DER con la logica de negocio actual, con mermaid u otra herramienta de grafico en .md propone opciones si otra es mas clara»
- **Prompt:** «genera la conexion a postgressql para usar como bd»
- **Qué revisé:** validación de stock al confirmar, pertenencia de productos, límites de acceso por comprador/cooperativa y atomicidad de las escrituras.
- **Qué quedó y por qué:** se implementaron endpoints de pedidos, pruebas, documentación y DER; se incorporó PostgreSQL como persistencia de backend. Los commits `1b79cac`, `a70f762` y `6feb339` reflejan el diseño y la implementación.

### Paso 7 · Corrección de esquema y experiencia de pedidos

- **Prompt:** «revisa el autenticacion que se rompió el refresh porque error: relation "sesiones_refresh" does not exist»
- **Prompt:** «diseña el front para pedidos»
- **Prompt:** «procede con la implementacion del front»
- **Prompt:** «como entro a las vistas de comprador, admin»
- **Qué revisé:** dependencias entre autenticación y esquema, vistas de comprador y cooperativa, y transiciones del pedido.
- **Qué quedó y por qué:** se añadió gestión de pedidos para comprador y cooperativa y se corrigió el esquema de sesiones. Los commits `d622c5a`, `0e6131f` y `03c7f8b` recogen estos cambios. La documentación aclara que confirmar un pedido descuenta stock y que comprador y cooperativa tienen permisos distintos.

### Paso 8 · Dashboard y reglas de análisis

- **Prompt:** «diseña para el admin un dashboard con ventas por producto y por mes»
- **Prompt:** «actualiza el contexto, y tambien el cambio para plantear el back y front»
- **Prompt:** «implementa el back del dashboard de ventas»
- **Prompt:** «implementa el front»
- **Prompt:** «explica como funcionan las ventas que tengo pedidos entregados pero no aparecen en el dashboard»
- **Prompt:** «actualiza el der»
- **Prompt:** «el init.sql esta actualizado?»
- **Qué revisé:** autorización exclusiva de administradores, consultas agregadas, descuentos, períodos y la diferencia entre `ventas` y `pedidos`.
- **Qué quedó y por qué:** se integraron API y dashboard con filtros y estadísticas. Se aclaró que un pedido entregado no se convierte automáticamente en una venta; las fuentes se deben distinguir para evitar totales engañosos. Los commits `57ec1da`, `cb928a9` y `1ff8eba` corresponden a la propuesta e integración inicial.

### Paso 9 · Datos de prueba, migraciones y estado actual

- **Prompt:** «actualiza el modelo de datos para que el init.sql sea funcional y agregale valores iniciales de prueba [...] respeta esos INSERT, llena valores validos completos en las otras tablas»
- **Prompt:** «corregi error: relation "sesiones_refresh" does not exist ese error e incorpora migrations al init, un solo archivo detecta el error no cambies nada todavia»
- **Qué revisé:** commits de inicialización, migración de sesiones, documentación del dashboard y cambios posteriores en pedidos y estadísticas.
- **Qué quedó y por qué:** el `init.sql` y los datos de desarrollo se alinearon con el esquema; se documentó la preparación de PostgreSQL. El commit `03c7f8b` registra la actualización de la inicialización y la eliminación de una migración redundante. Los commits `bff6466`, `d9a4723` y `88517c3` muestran el estado más reciente: mejoras de interfaz y filtros, estadísticas ampliadas, visualizaciones y análisis para apoyar decisiones de ventas.

### Paso 10 · Revisar la vista principal después del login

- **Prompt:** «analiza la vista principal actual, y diseña una mejor para que se vean todos los articulos despues de loguearse, y no ese banner que ocupa la mitad de la pantalla»
- **Qué revisé:** la jerarquía visual de la vista autenticada y el espacio disponible para el catálogo luego del inicio de sesión.
- **Qué quedó y por qué:** se planteó priorizar los artículos y reducir el espacio dedicado al banner para que el catálogo sea visible con menos desplazamiento.

### Paso 11 · Implementar la nueva vista principal

- **Prompt:** «implementa el nuevo diseño»
- **Qué revisé:** la integración del diseño con navegación por rol, catálogo, pedidos y estilos adaptables.
- **Qué quedó y por qué:** se actualizaron la aplicación y la vista de pedidos para dar más espacio al contenido y mejorar la exploración de productos. El commit `d9a4723` registra estas mejoras de interfaz y filtrado.

### Paso 12 · Rediseñar el resumen como dashboard de ventas

- **Prompt:** «analiza el resumen, quiero que sea un dashboard de ventas, con graficos de torta y ayude a tomar decisiones en base a los productos vendidos por mes segun precio y cantidad»
- **Qué revisé:** qué métricas por producto y mes permiten comparar ingresos y unidades y cómo presentarlas para apoyar decisiones, conservando alternativas accesibles al gráfico.
- **Qué quedó y por qué:** se amplió el resumen con análisis por producto, participación en ingresos y unidades, visualizaciones de torta y señales orientativas para interpretar el rendimiento. El commit `88517c3` registra los gráficos y las funciones de análisis y clasificación.

### Paso 13 · Agregar el conmutador y actualizar el contrato

- **Prompt:** «agrega el conmutador y actualiza el contrato»
- **Qué revisé:** cómo distinguir estadísticas de ventas directas, pedidos de tienda y una vista consolidada, sin confundir pedidos con ventas.
- **Qué quedó y por qué:** se agregó el parámetro `fuente` (`ventas`, `pedidos` o `ambas`) al endpoint de estadísticas y se actualizaron la respuesta, validaciones, consultas y documentación del contrato. El commit `88517c3` incluye la ampliación de la API y su documentación.

## Decisiones que tomó el equipo (y no la IA)

- El diseño debía mostrarse antes de guardarse cuando el usuario pidió explícitamente revisarlo.
- Un comprador puede explorar productos de varias cooperativas, pero cada pedido confirmado contiene productos de una sola.
- No se deben borrar archivos o módulos sin autorización.
- El dashboard debe distinguir ventas directas de pedidos; un pedido entregado no se suma silenciosamente como venta.

## Qué skill usaría más y por qué

Usaría **revisar-acceso** al cambiar endpoints o consultas. La aplicación maneja datos privados por cooperativa y roles distintos; revisar que cada lectura y escritura obtenga la cooperativa desde la identidad autenticada ayuda a prevenir accesos cruzados.
