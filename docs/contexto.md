# Feria Andina

Feria Andina es una aplicación para que cooperativas gestionen productos, stock y ventas. La pila prevista es React, TypeScript y Redux Toolkit en el frontend, y Node, Express y PostgreSQL en el backend.

Los usuarios son globales y pueden comprar en distintas cooperativas. Cada compra corresponde a una sola cooperativa; un usuario puede realizar compras separadas en otras cooperativas. El login identifica al usuario, no a una cooperativa. El diseño contempla credenciales con contraseña hasheada, JWT de acceso breve y refresh tokens rotativos almacenados como hash.

El esquema y `db.json` son provisionales. La autenticación, el control transaccional del stock y el flujo de compra todavía no están implementados.