# Configurar PostgreSQL

El backend usa un pool `pg` para las consultas de autenticación, productos, catálogo y pedidos. El pool fija `search_path` en `feria_andina`, el esquema creado por `init.sql`. Al iniciar, verifica la conexión y comprueba que exista `sesiones_refresh`; si falta configuración o esquema requerido, el servidor no empieza a escuchar. El pool se cierra al recibir `SIGINT` o `SIGTERM`.

## Preparar la base

1. Crear una base PostgreSQL vacía.
2. Configurar `DATABASE_URL` en el entorno del proceso. Formato:

   ```text
   postgresql://<usuario>:<contraseña>@<host>:5432/<base>
   ```

   No incluir esta URI en el repositorio ni compartirla en mensajes. El script local de desarrollo ya carga `.env` si existe; este archivo no se crea ni se modifica como parte de esta configuración.
3. Desde `backend/`, ejecutar el esquema una sola vez contra esa base:

   ```powershell
   psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f .\src\database\init.sql
   ```

   `init.sql` no es idempotente: no volver a ejecutarlo sobre un esquema ya creado. La aplicación no ejecuta DDL ni altera el esquema al arrancar.
4. Iniciar el backend con `npm run dev` o `npm start`.

Si la base ya tenía el esquema pero no la tabla de sesiones refresh, aplicar solo la migración aditiva:

```powershell
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f .\src\database\migrations\001_sesiones_refresh.sql
```

La migración crea `feria_andina.sesiones_refresh` si todavía no existe; no hace falta volver a ejecutar `init.sql`.

## Datos iniciales

`backend/src/database/db.json` deja de ser la fuente de datos en el servidor: el backend conectado a PostgreSQL no carga ni sincroniza ese archivo. `init.sql` crea las tablas y vistas, pero no inserta usuarios, cooperativas ni productos. Antes de probar el login o las rutas de negocio, cargar datos iniciales en PostgreSQL mediante un proceso de seed/migración revisado para esa base.

Las pruebas automatizadas usan repositorios en memoria y no requieren una base PostgreSQL. Para validar una conexión real, configurar `DATABASE_URL`, ejecutar el esquema manualmente y arrancar la aplicación.
