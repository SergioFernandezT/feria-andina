import type { Pool } from 'pg';
import {
    convertirNumeroSeguro,
    ejecutarTransaccion,
} from '../database/postgres';
import type {
    CredencialesEncontradas,
    MembresiaActiva,
    PerfilAutenticado,
    RepositorioAutenticacion,
} from './repositorio';

interface UsuarioRow {
    id: string;
    nombre: string;
    email: string;
    activo: boolean;
}

interface CredencialesRow extends UsuarioRow {
    hash_contrasena: string | null;
}

interface MembresiaRow {
    cooperativa_id: string;
    cooperativa_nombre?: string;
    usuario_id: string;
    rol: string;
}

interface SesionRow {
    usuario_id: string;
}

export function crearRepositorioAutenticacionPostgres(
    pool: Pool,
): RepositorioAutenticacion {
    return {
        async buscarCredenciales(email): Promise<CredencialesEncontradas> {
            const resultado = await pool.query<CredencialesRow>(
                `SELECT u.id, u.nombre, u.email, u.activo, c.hash_contrasena
                 FROM usuarios u
                 LEFT JOIN credenciales_usuario c ON c.usuario_id = u.id
                 WHERE LOWER(TRIM(u.email)) = LOWER(TRIM($1))
                 LIMIT 1`,
                [email],
            );
            const fila = resultado.rows[0];
            let hashComparacion = fila?.hash_contrasena ?? null;
            if (!hashComparacion) {
                const referencia = await pool.query<{ hash_contrasena: string }>(
                    `SELECT hash_contrasena
                     FROM credenciales_usuario
                     ORDER BY usuario_id
                     LIMIT 1`,
                );
                hashComparacion = referencia.rows[0]?.hash_contrasena ?? null;
            }

            return {
                usuario: fila
                    ? {
                          id: convertirNumeroSeguro(fila.id, 'usuarios.id'),
                          nombre: fila.nombre,
                          email: fila.email,
                          activo: fila.activo,
                      }
                    : null,
                hashContrasena: fila?.hash_contrasena ?? null,
                hashComparacion,
            };
        },

        async obtenerPerfil(usuarioId): Promise<PerfilAutenticado | null> {
            const usuarios = await pool.query<UsuarioRow>(
                `SELECT id, nombre, email, activo
                 FROM usuarios
                 WHERE id = $1 AND activo = true`,
                [usuarioId],
            );
            const usuario = usuarios.rows[0];
            if (!usuario) {
                return null;
            }

            const membresias = await pool.query<MembresiaRow>(
                `SELECT cu.cooperativa_id, c.nombre AS cooperativa_nombre, cu.usuario_id, cu.rol
                 FROM cooperativa_usuarios cu
                 JOIN cooperativas c ON c.id = cu.cooperativa_id
                 WHERE cu.usuario_id = $1 AND cu.activo = true`,
                [usuarioId],
            );
            const membresia = membresias.rows.length === 1 ? membresias.rows[0] : undefined;
            const rol =
                membresia?.rol === 'admin' || membresia?.rol === 'vendedor'
                    ? membresia.rol
                    : null;

            return {
                id: convertirNumeroSeguro(usuario.id, 'usuarios.id'),
                nombre: usuario.nombre,
                email: usuario.email,
                membresiaActiva:
                    membresia && rol
                        ? {
                              cooperativaId: convertirNumeroSeguro(
                                  membresia.cooperativa_id,
                                  'cooperativa_usuarios.cooperativa_id',
                              ),
                              cooperativaNombre: membresia.cooperativa_nombre ?? '',
                              rol,
                          }
                        : null,
            };
        },

        async usuarioActivo(usuarioId): Promise<boolean> {
            const resultado = await pool.query<{ existe: boolean }>(
                `SELECT EXISTS (
                    SELECT 1 FROM usuarios WHERE id = $1 AND activo = true
                 ) AS existe`,
                [usuarioId],
            );
            return resultado.rows[0]?.existe === true;
        },

        async clienteIdPorUsuario(usuarioId): Promise<number | null> {
            const resultado = await pool.query<{ id: string }>(
                `SELECT id FROM clientes WHERE usuario_id = $1`,
                [usuarioId],
            );
            const id = resultado.rows[0]?.id;
            return id === undefined ? null : convertirNumeroSeguro(id, 'clientes.id');
        },

        async membresiasActivas(usuarioId): Promise<MembresiaActiva[]> {
            const resultado = await pool.query<MembresiaRow>(
                `SELECT cooperativa_id, usuario_id, rol
                 FROM cooperativa_usuarios
                 WHERE usuario_id = $1 AND activo = true`,
                [usuarioId],
            );
            return resultado.rows.map((fila) => ({
                cooperativa_id: convertirNumeroSeguro(
                    fila.cooperativa_id,
                    'cooperativa_usuarios.cooperativa_id',
                ),
                usuario_id: convertirNumeroSeguro(
                    fila.usuario_id,
                    'cooperativa_usuarios.usuario_id',
                ),
                rol: fila.rol,
                activo: true,
            }));
        },

        async crearSesionRefresh(usuarioId, hashToken, expiraEn): Promise<void> {
            await pool.query(
                `INSERT INTO sesiones_refresh (usuario_id, hash_token, expira_en)
                 VALUES ($1, $2, $3)`,
                [usuarioId, hashToken, expiraEn],
            );
        },

        async rotarSesionRefresh(
            hashOriginal,
            hashNuevo,
            expiraEn,
        ): Promise<number | null> {
            return ejecutarTransaccion(pool, async (cliente) => {
                const revocada = await cliente.query<SesionRow>(
                    `UPDATE sesiones_refresh
                     SET revocada_en = now()
                     WHERE hash_token = $1
                       AND revocada_en IS NULL
                       AND expira_en > now()
                     RETURNING usuario_id`,
                    [hashOriginal],
                );
                const usuarioIdTexto = revocada.rows[0]?.usuario_id;
                if (!usuarioIdTexto) {
                    return null;
                }

                const usuarioId = convertirNumeroSeguro(
                    usuarioIdTexto,
                    'sesiones_refresh.usuario_id',
                );
                const usuario = await cliente.query<{ activo: boolean }>(
                    `SELECT activo FROM usuarios WHERE id = $1`,
                    [usuarioId],
                );
                if (usuario.rows[0]?.activo !== true) {
                    return null;
                }

                await cliente.query(
                    `INSERT INTO sesiones_refresh (usuario_id, hash_token, expira_en)
                     VALUES ($1, $2, $3)`,
                    [usuarioId, hashNuevo, expiraEn],
                );
                return usuarioId;
            });
        },

        async revocarSesionRefresh(hashToken): Promise<void> {
            await pool.query(
                `UPDATE sesiones_refresh
                 SET revocada_en = now()
                 WHERE hash_token = $1 AND revocada_en IS NULL`,
                [hashToken],
            );
        },
    };
}
