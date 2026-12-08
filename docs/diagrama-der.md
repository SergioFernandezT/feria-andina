# Diagrama entidad-relación

Este DER representa el modelo de negocio definido actualmente en `backend/src/database/init.sql`: identidad, membresías, catálogo e inventario, ventas y pedidos de compradores. La aplicación utiliza PostgreSQL para autenticación, productos y pedidos; el dashboard consulta las tablas de ventas existentes para obtener estadísticas. Mermaid se usa porque GitHub y varios editores Markdown pueden renderizarlo en línea.

```mermaid
erDiagram
    COOPERATIVAS {
        bigint id PK
        text nombre
        timestamptz creada_en
    }

    USUARIOS {
        bigint id PK
        text nombre
        text email UK
        boolean activo
        timestamptz creado_en
    }

    CREDENCIALES_USUARIO {
        bigint usuario_id PK, FK
        text hash_contrasena
        timestamptz actualizada_en
    }

    SESIONES_REFRESH {
        bigint id PK
        bigint usuario_id FK
        text hash_token UK
        timestamptz expira_en
        timestamptz revocada_en
        timestamptz creada_en
    }

    CLIENTES {
        bigint id PK
        bigint usuario_id FK, UK
        text telefono
        timestamptz creado_en
    }

    COOPERATIVA_USUARIOS {
        bigint cooperativa_id PK, FK
        bigint usuario_id PK, FK
        text rol
        boolean activo
    }

    PRODUCTOS {
        bigint id PK
        bigint cooperativa_id FK
        text sku
        text nombre
        text descripcion
        numeric precio
        boolean activo
        timestamptz creado_en
    }

    EXISTENCIAS {
        bigint cooperativa_id PK, FK
        bigint producto_id PK, FK
        numeric cantidad
    }

    VENTAS {
        bigint id PK
        bigint cooperativa_id
        bigint vendedor_id
        bigint cliente_id FK
        text estado
        timestamptz fecha
    }

    DETALLE_VENTA {
        bigint id PK
        bigint cooperativa_id FK
        bigint venta_id FK
        bigint producto_id FK
        numeric cantidad
        numeric precio_unitario
        numeric descuento
        numeric subtotal "calculado"
    }

    PEDIDOS {
        bigint id PK
        bigint cooperativa_id FK
        bigint cliente_id FK
        text estado
        timestamptz creado_en
        timestamptz actualizado_en
    }

    DETALLE_PEDIDO {
        bigint id PK
        bigint cooperativa_id FK
        bigint pedido_id FK
        bigint producto_id FK
        text nombre_producto "snapshot"
        numeric cantidad
        numeric precio_unitario
        numeric subtotal "calculado"
    }

    MOVIMIENTOS_STOCK {
        bigint id PK
        bigint cooperativa_id FK
        bigint producto_id FK
        bigint venta_id FK
        bigint pedido_id FK
        text tipo
        numeric variacion
        timestamptz creado_en
    }

    USUARIOS ||--o| CREDENCIALES_USUARIO : autentica
    USUARIOS ||--o{ SESIONES_REFRESH : mantiene
    USUARIOS ||--o| CLIENTES : puede_tener_perfil
    USUARIOS ||--o{ COOPERATIVA_USUARIOS : integra
    COOPERATIVAS ||--o{ COOPERATIVA_USUARIOS : tiene_miembros

    COOPERATIVAS ||--o{ PRODUCTOS : ofrece
    PRODUCTOS ||--o| EXISTENCIAS : controla

    COOPERATIVA_USUARIOS ||--o{ VENTAS : vendedor_de
    CLIENTES o|--o{ VENTAS : compra_opcional
    VENTAS ||--o{ DETALLE_VENTA : contiene
    PRODUCTOS ||--o{ DETALLE_VENTA : vendido_en

    COOPERATIVAS ||--o{ PEDIDOS : recibe
    CLIENTES ||--o{ PEDIDOS : realiza
    PEDIDOS ||--o{ DETALLE_PEDIDO : contiene
    PRODUCTOS ||--o{ DETALLE_PEDIDO : solicitado_en

    PRODUCTOS ||--o{ MOVIMIENTOS_STOCK : registra
    DETALLE_VENTA o|--o{ MOVIMIENTOS_STOCK : puede_originar
    DETALLE_PEDIDO o|--o{ MOVIMIENTOS_STOCK : puede_originar
```

## Reglas de negocio que complementan el DER

- **Membresías y aislamiento:** `cooperativa_usuarios` relaciona usuarios internos con cooperativas y su rol (`admin` o `vendedor`). La API obtiene la cooperativa desde la membresía activa; las lecturas y escrituras de gestión quedan limitadas a ella.
- **Identidad del comprador:** un cliente corresponde a un usuario. Los pedidos se asocian al cliente derivado del usuario autenticado, no a un `cliente_id` enviado por quien solicita.
- **Catálogo e inventario:** cada producto pertenece a una cooperativa. El SKU es único dentro de esa cooperativa cuando está informado. Las existencias se identifican por el par `(cooperativa_id, producto_id)` y no pueden ser negativas.
- **Pedido confirmado:** un pedido contiene productos de una sola cooperativa. El backend exige al menos una línea, cantidades positivas con hasta tres decimales y stock suficiente. El nombre y precio unitario se guardan en el detalle como datos históricos; el subtotal se redondea a dos decimales.
- **Flujo del pedido:** `recibido → preparado → entregado`. Solo se cancela desde `recibido`; la cancelación repone existencias y agrega movimientos compensatorios. Un pedido no es una venta y no requiere vendedor.
- **Ventas:** una venta se atribuye a un usuario que pertenece a la cooperativa y puede tener un cliente opcional. Sus líneas guardan precio y descuento; el descuento va de `0` a `1`.
- **Dashboard de ventas:** las estadísticas se calculan solo con `ventas.estado = 'confirmada'`, agrupadas por `ventas.fecha`; los ingresos suman `detalle_venta.subtotal`. Los pedidos entregados no aparecen como ventas y no hay una relación directa entre `pedidos` y `ventas` ni una conversión automática. La aplicación todavía no registra ventas mediante un flujo de escritura, aunque el esquema y el endpoint de consulta sí existen.
- **Movimientos:** una variación negativa registra salida (`venta` o `pedido`); una positiva registra entrada, devolución o reposición por cancelación. Un movimiento no puede referenciar simultáneamente una venta y un pedido. Los movimientos de ajustes no requieren una línea de venta/pedido.
- **Atomicidad:** confirmar o cancelar un pedido actualiza pedido, detalle, existencia y movimientos en una transacción PostgreSQL con bloqueos de fila para coordinar confirmaciones concurrentes.

## Notas sobre las restricciones del esquema

- Las relaciones de ventas usan claves foráneas compuestas para asegurar que la venta, el vendedor y sus productos pertenezcan a la misma cooperativa.
- `detalle_venta.subtotal` y `detalle_pedido.subtotal` son columnas generadas. Los totales de encabezado se calculan mediante las vistas `totales_ventas` y `totales_pedidos`; no se almacenan en `ventas` ni en `pedidos`.
- La base permite que un pedido o una venta no tenga líneas; la API de pedidos impone que un pedido nuevo tenga al menos una.
- El DER describe el modelo relacional documentado en `init.sql`. El esquema se aplica manualmente y la aplicación no lo crea ni importa datos al arrancar. La configuración está en [postgresql.md](./postgresql.md).

## Otras formas de visualizarlo

- **Mermaid (elegido):** mejor para documentación versionada y renderizado directo en Markdown.
- **DBML:** útil si se quiere revisar el esquema y exportarlo a SQL; puede ser más preciso para claves compuestas, pero no se renderiza como diagrama en todos los visores Markdown.
- **Graphviz:** recomendable para una lámina grande o un diagrama con diseño visual controlado; requiere mantener aparte la fuente `.dot` o generar una imagen.
