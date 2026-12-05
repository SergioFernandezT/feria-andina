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
    usuario_id      bigint NOT NULL REFERENCES usuarios(id),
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

CREATE TABLE movimientos_stock (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cooperativa_id  bigint NOT NULL,
    producto_id     bigint NOT NULL,
    venta_id        bigint,
    tipo            text NOT NULL
                    CHECK (tipo IN ('entrada', 'venta', 'devolucion', 'ajuste')),
    variacion       numeric(12, 3) NOT NULL CHECK (variacion <> 0),
    creado_en       timestamptz NOT NULL DEFAULT now(),
    CHECK (
        tipo = 'ajuste'
        OR (tipo IN ('entrada', 'devolucion') AND variacion > 0)
        OR (tipo = 'venta' AND variacion < 0)
    ),
    CHECK (tipo <> 'venta' OR venta_id IS NOT NULL),
    FOREIGN KEY (cooperativa_id, producto_id)
        REFERENCES productos(cooperativa_id, id),
    FOREIGN KEY (cooperativa_id, venta_id, producto_id)
        REFERENCES detalle_venta(cooperativa_id, venta_id, producto_id)
);

CREATE INDEX ventas_cooperativa_fecha_idx
    ON ventas(cooperativa_id, fecha DESC);

CREATE INDEX ventas_cliente_fecha_idx
    ON ventas(cliente_id, fecha DESC)
    WHERE cliente_id IS NOT NULL;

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
