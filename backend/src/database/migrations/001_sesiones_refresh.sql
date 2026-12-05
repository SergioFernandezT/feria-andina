CREATE SCHEMA IF NOT EXISTS feria_andina;

CREATE TABLE IF NOT EXISTS feria_andina.sesiones_refresh (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id      bigint NOT NULL REFERENCES feria_andina.usuarios(id),
    hash_token      text NOT NULL UNIQUE,
    expira_en       timestamptz NOT NULL,
    revocada_en     timestamptz,
    creada_en       timestamptz NOT NULL DEFAULT now()
);
