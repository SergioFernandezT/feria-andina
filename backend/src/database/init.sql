BEGIN;

CREATE SCHEMA IF NOT EXISTS feria_andina;

SET search_path TO feria_andina;

CREATE TABLE cooperativas (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre      text NOT NULL,
    creada_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usuarios (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre      text NOT NULL,
    email       text NOT NULL UNIQUE,
    activo      boolean NOT NULL DEFAULT true,
    creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE clientes (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  bigint NOT NULL UNIQUE REFERENCES usuarios(id),
    telefono    text,
    creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE credenciales_usuario (
    usuario_id       bigint PRIMARY KEY REFERENCES usuarios(id),
    hash_contrasena  text NOT NULL,
    actualizada_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sesiones_refresh (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id      bigint NOT NULL REFERENCES feria_andina.usuarios(id),
    hash_token      text NOT NULL UNIQUE,
    expira_en       timestamptz NOT NULL,
    revocada_en     timestamptz,
    creada_en       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cooperativa_usuarios (
    cooperativa_id bigint NOT NULL REFERENCES cooperativas(id),
    usuario_id     bigint NOT NULL REFERENCES usuarios(id),
    rol            text NOT NULL CHECK (rol IN ('admin', 'vendedor')),
    activo         boolean NOT NULL DEFAULT true,
    PRIMARY KEY (cooperativa_id, usuario_id)
);

CREATE INDEX cooperativa_usuarios_usuario_activo_idx
    ON cooperativa_usuarios (usuario_id)
    WHERE activo;

CREATE TABLE productos (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id  bigint NOT NULL REFERENCES cooperativas(id),
    sku             text,
    nombre          text NOT NULL,
    descripcion     text,
    precio          numeric(12, 2) NOT NULL CHECK (precio >= 0),
    activo          boolean NOT NULL DEFAULT true,
    creado_en       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (cooperativa_id, id),
    UNIQUE (cooperativa_id, sku)
);

CREATE TABLE existencias (
    cooperativa_id  bigint NOT NULL,
    producto_id     bigint NOT NULL,
    cantidad        numeric(12, 3) NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
    PRIMARY KEY (cooperativa_id, producto_id),
    FOREIGN KEY (cooperativa_id, producto_id)
        REFERENCES productos(cooperativa_id, id)
);

CREATE TABLE ventas (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id  bigint NOT NULL,
    vendedor_id     bigint NOT NULL,
    cliente_id      bigint REFERENCES clientes(id),
    estado          text NOT NULL DEFAULT 'confirmada'
                    CHECK (estado IN ('borrador', 'confirmada', 'anulada')),
    fecha           timestamptz NOT NULL DEFAULT now(),
    UNIQUE (cooperativa_id, id),
    FOREIGN KEY (cooperativa_id, vendedor_id)
        REFERENCES cooperativa_usuarios(cooperativa_id, usuario_id)
);

CREATE TABLE detalle_venta (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id      bigint NOT NULL,
    venta_id            bigint NOT NULL,
    producto_id         bigint NOT NULL,
    cantidad            numeric(12, 3) NOT NULL CHECK (cantidad > 0),
    precio_unitario     numeric(12, 2) NOT NULL CHECK (precio_unitario >= 0),
    descuento           numeric(5, 4) NOT NULL DEFAULT 0
                        CHECK (descuento BETWEEN 0 AND 1),
    subtotal            numeric(14, 2) GENERATED ALWAYS AS
                        (round(precio_unitario * cantidad * (1 - descuento), 2)) STORED,
    UNIQUE (cooperativa_id, venta_id, producto_id),
    FOREIGN KEY (cooperativa_id, venta_id)
        REFERENCES ventas(cooperativa_id, id),
    FOREIGN KEY (cooperativa_id, producto_id)
        REFERENCES productos(cooperativa_id, id)
);

CREATE TABLE pedidos (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id  bigint NOT NULL REFERENCES cooperativas(id),
    cliente_id      bigint NOT NULL REFERENCES clientes(id),
    estado          text NOT NULL DEFAULT 'recibido'
                    CHECK (estado IN ('recibido', 'preparado', 'entregado', 'cancelado')),
    creado_en       timestamptz NOT NULL DEFAULT now(),
    actualizado_en  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (cooperativa_id, id)
);

CREATE TABLE detalle_pedido (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id      bigint NOT NULL,
    pedido_id           bigint NOT NULL,
    producto_id         bigint NOT NULL,
    nombre_producto     text NOT NULL,
    cantidad            numeric(12, 3) NOT NULL CHECK (cantidad > 0),
    precio_unitario     numeric(12, 2) NOT NULL CHECK (precio_unitario >= 0),
    subtotal            numeric(14, 2) GENERATED ALWAYS AS
                        (round(precio_unitario * cantidad, 2)) STORED,
    UNIQUE (cooperativa_id, pedido_id, producto_id),
    FOREIGN KEY (cooperativa_id, pedido_id)
        REFERENCES pedidos(cooperativa_id, id),
    FOREIGN KEY (cooperativa_id, producto_id)
        REFERENCES productos(cooperativa_id, id)
);

CREATE TABLE movimientos_stock (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id  bigint NOT NULL,
    producto_id     bigint NOT NULL,
    venta_id        bigint,
    pedido_id       bigint,
    tipo            text NOT NULL
                    CHECK (
                        tipo IN (
                            'entrada',
                            'venta',
                            'devolucion',
                            'ajuste',
                            'pedido',
                            'cancelacion_pedido'
                        )
                    ),
    variacion       numeric(12, 3) NOT NULL CHECK (variacion <> 0),
    creado_en       timestamptz NOT NULL DEFAULT now(),
    CHECK (
        tipo = 'ajuste'
        OR (tipo IN ('entrada', 'devolucion', 'cancelacion_pedido') AND variacion > 0)
        OR (tipo IN ('venta', 'pedido') AND variacion < 0)
    ),
    CHECK (tipo <> 'venta' OR venta_id IS NOT NULL),
    CHECK (tipo NOT IN ('pedido', 'cancelacion_pedido') OR pedido_id IS NOT NULL),
    CHECK (pedido_id IS NULL OR venta_id IS NULL),
    FOREIGN KEY (cooperativa_id, producto_id)
        REFERENCES productos(cooperativa_id, id),
    FOREIGN KEY (cooperativa_id, venta_id, producto_id)
        REFERENCES detalle_venta(cooperativa_id, venta_id, producto_id),
    FOREIGN KEY (cooperativa_id, pedido_id, producto_id)
        REFERENCES detalle_pedido(cooperativa_id, pedido_id, producto_id)
);

CREATE INDEX ventas_cooperativa_fecha_idx
    ON ventas(cooperativa_id, fecha DESC);

CREATE INDEX ventas_cliente_fecha_idx
    ON ventas(cliente_id, fecha DESC)
    WHERE cliente_id IS NOT NULL;

CREATE INDEX pedidos_cooperativa_fecha_idx
    ON pedidos(cooperativa_id, creado_en DESC);

CREATE INDEX pedidos_cliente_fecha_idx
    ON pedidos(cliente_id, creado_en DESC);

CREATE INDEX movimientos_stock_producto_fecha_idx
    ON movimientos_stock(cooperativa_id, producto_id, creado_en DESC);

CREATE VIEW totales_ventas AS
SELECT
    v.cooperativa_id,
    v.id AS venta_id,
    COALESCE(SUM(d.subtotal), 0) AS total
FROM ventas v
LEFT JOIN detalle_venta d
    ON d.cooperativa_id = v.cooperativa_id
   AND d.venta_id = v.id
GROUP BY v.cooperativa_id, v.id;

CREATE VIEW totales_pedidos AS
SELECT
    p.cooperativa_id,
    p.id AS pedido_id,
    COALESCE(SUM(d.subtotal), 0) AS total
FROM pedidos p
LEFT JOIN detalle_pedido d
    ON d.cooperativa_id = p.cooperativa_id
   AND d.pedido_id = p.id
GROUP BY p.cooperativa_id, p.id;

INSERT INTO feria_andina.cooperativas (nombre, creada_en) VALUES
    ('Cooperativa Miel del Norte', '2026-11-01T09:00:00Z'),
    ('Cooperativa Tejedoras Andinas', '2026-11-01T09:30:00Z');

INSERT INTO feria_andina.usuarios ( nombre, email, activo, creado_en) VALUES
( 'Lucía Fernández', 'lucia.fernandez@example.com', true, '2026-12-02T09:00:00Z'),
( 'Mateo Rojas', 'mateo.rojas@example.com', true, '2026-12-02T09:10:00Z'),
( 'Sofía Quispe', 'sofia.quispe@example.com', true, '2026-12-02T09:20:00Z'),
( 'Usuario Demo', 'demo@feria-andina.test', true, '2026-12-04T23:00:00Z'),
( 'Comprador Demo', 'comprador@feria-andina.test', true, '2026-12-05T02:38:00Z');

INSERT INTO feria_andina.credenciales_usuario (usuario_id, hash_contrasena) VALUES
(4, 'scrypt$b1-sF7tbrAWm-8LCHLo0Rw$r10Q3cfV6PT-C90-7htYLhiyxYSPDJjnyqXhMBkoATMssz5S6kj86kmDyMOdI2pFNKq67l7pyrseLNzCZqUsfA'),
(5, 'scrypt$lVcKhapkjDXPwGf45p4zOg$5Gagc0K8anZQwZnFmN6L7BvJBACC_UMqZf0iGSpUbPj3vbxvx2FZsA8Va9R96MeTPuY2L2GHQ-FJNxm4OtbrBg');

INSERT INTO feria_andina.clientes (usuario_id, telefono, creado_en) VALUES
    (3, '+54 11 5555-0103', '2026-12-02T09:20:00Z'),
    (5, '+54 11 5555-0105', '2026-12-05T02:38:00Z');

INSERT INTO feria_andina.cooperativa_usuarios
    (cooperativa_id, usuario_id, rol, activo) VALUES
    (1, 1, 'admin', true),
    (1, 2, 'vendedor', true),
    (1, 4, 'admin', true),
    (2, 3, 'admin', true);

INSERT INTO feria_andina.productos
    (cooperativa_id, sku, nombre, descripcion, precio, activo, creado_en) VALUES
    (1, 'MN-MIEL-500', 'Miel de abeja 500 g', 'Miel regional de producción artesanal.', 7500.00, true, '2026-11-01T10:00:00Z'),
    (1, 'MN-DULCE-450', 'Dulce de leche 450 g', 'Dulce de leche artesanal.', 4800.00, true, '2026-11-01T10:10:00Z'),
    (1, 'MN-QUESO-1K', 'Queso de campo 1 kg', 'Queso de campo elaborado por la cooperativa.', 8900.00, true, '2026-11-01T10:20:00Z'),
    (2, 'TA-PONCHO-01', 'Poncho andino', 'Poncho tejido a mano en lana.', 30000.00, true, '2026-11-01T10:30:00Z');

INSERT INTO feria_andina.existencias (cooperativa_id, producto_id, cantidad) VALUES
    (1, 1, 24.000),
    (1, 2, 18.000),
    (1, 3, 10.000),
    (2, 4, 15.000);

INSERT INTO feria_andina.ventas
    (cooperativa_id, vendedor_id, cliente_id, estado, fecha) VALUES
    (1, 2, 1, 'confirmada', '2026-11-10T14:30:00Z'),
    (1, 4, 2, 'confirmada', '2026-11-22T16:45:00Z');

INSERT INTO feria_andina.detalle_venta
    (cooperativa_id, venta_id, producto_id, cantidad, precio_unitario, descuento) VALUES
    (1, 1, 1, 2.000, 7500.00, 0.1000),
    (1, 1, 2, 1.000, 4800.00, 0.0000),
    (1, 2, 1, 1.000, 7500.00, 0.0000),
    (1, 2, 3, 2.000, 8900.00, 0.0500);

INSERT INTO feria_andina.pedidos
    (cooperativa_id, cliente_id, estado, creado_en, actualizado_en) VALUES
    (1, 2, 'entregado', '2026-12-05T03:00:00Z', '2026-12-06T15:00:00Z');

INSERT INTO feria_andina.detalle_pedido
    (cooperativa_id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario) VALUES
    (1, 1, 1, 'Miel de abeja 500 g', 3.000, 7500.00),
    (1, 1, 2, 'Dulce de leche 450 g', 1.000, 4800.00);

INSERT INTO feria_andina.movimientos_stock
    (cooperativa_id, producto_id, venta_id, pedido_id, tipo, variacion, creado_en) VALUES
    (1, 1, NULL, NULL, 'entrada', 30.000, '2026-11-01T11:00:00Z'),
    (1, 2, NULL, NULL, 'entrada', 20.000, '2026-11-01T11:00:00Z'),
    (1, 3, NULL, NULL, 'entrada', 12.000, '2026-11-01T11:00:00Z'),
    (2, 4, NULL, NULL, 'entrada', 15.000, '2026-11-01T11:00:00Z'),
    (1, 1, 1, NULL, 'venta', -2.000, '2026-11-10T14:30:00Z'),
    (1, 2, 1, NULL, 'venta', -1.000, '2026-11-10T14:30:00Z'),
    (1, 1, 2, NULL, 'venta', -1.000, '2026-11-22T16:45:00Z'),
    (1, 3, 2, NULL, 'venta', -2.000, '2026-11-22T16:45:00Z'),
    (1, 1, NULL, 1, 'pedido', -3.000, '2026-12-05T03:00:00Z'),
    (1, 2, NULL, 1, 'pedido', -1.000, '2026-12-05T03:00:00Z');

COMMIT;
