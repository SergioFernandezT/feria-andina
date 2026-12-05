# Instrucciones para Feria Andina

## Estructura
- Frontend: `frontend/` — React, TypeScript y Redux Toolkit.
- Backend: `backend/` — Node.js, Express y TypeScript.
- El esquema PostgreSQL está en `backend/src/database/init.sql`.
- `backend/src/database/db.json` es almacenamiento provisional; no asumir que PostgreSQL está conectado.

## Convenciones
- Usar TypeScript estricto; no usar `any`.
- Usar nombres de dominio en español y seguir el estilo existente.
- Hacer cambios pequeños y relacionados con la solicitud.
- No borrar archivos existentes sin autorización explícita.
- No agregar dependencias sin consultarlo primero.

## Seguridad y datos
- Nunca leer ni modificar archivos `.env`.
- No incluir secretos ni credenciales reales en el código.
- Para productos y otros datos privados, obtener la cooperativa desde la identidad autenticada y su membresía activa; nunca confiar en un `cooperativa_id` del body o la query.
- Mantener las comprobaciones de rol y el aislamiento por cooperativa en cada lectura y escritura.

## Validación
- Agregar pruebas focalizadas para el comportamiento nuevo o corregido.
- Frontend: ejecutar los scripts pertinentes de `frontend/package.json`.
- Backend: ejecutar tests y build desde `backend/`.
- No afirmar que una validación pasó si no se pudo ejecutar.