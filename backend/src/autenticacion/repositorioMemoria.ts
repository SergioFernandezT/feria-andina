import type { DatosAplicacion } from '../database/modelos';
import type {
    CredencialesEncontradas,
    MembresiaActiva,
    PerfilAutenticado,
    RepositorioAutenticacion,
} from './repositorio';

interface SesionMemoria {
    usuarioId: number;
    expiraEn: number;
}

export function crearRepositorioAutenticacionMemoria(
    datos: DatosAplicacion,
): RepositorioAutenticacion {
    const sesiones = new Map<string, SesionMemoria>();

    return {
        async buscarCredenciales(email): Promise<CredencialesEncontradas> {
            const normalizado = email.trim().toLowerCase();
            const usuario = datos.usuarios.find(
                (item) => item.email.trim().toLowerCase() === normalizado,
            );
            const credencial = usuario
                ? datos.credenciales_usuario.find((item) => item.usuario_id === usuario.id)
                : undefined;

            return {
                usuario: usuario ? { ...usuario } : null,
                hashContrasena: credencial?.hash_contrasena ?? null,
                hashComparacion:
                    credencial?.hash_contrasena ??
                    datos.credenciales_usuario[0]?.hash_contrasena ??
                    null,
            };
        },

        async obtenerPerfil(usuarioId): Promise<PerfilAutenticado | null> {
            const usuario = datos.usuarios.find(
                (item) => item.id === usuarioId && item.activo,
            );
            if (!usuario) {
                return null;
            }

            const membresias = datos.cooperativa_usuarios.filter(
                (item) => item.usuario_id === usuarioId && item.activo,
            );
            const membresia = membresias.length === 1 ? membresias[0] : undefined;
            const cooperativa = membresia
                ? datos.cooperativas.find((item) => item.id === membresia.cooperativa_id)
                : undefined;
            const rol =
                membresia?.rol === 'admin' || membresia?.rol === 'vendedor'
                    ? membresia.rol
                    : null;

            return {
                id: usuario.id,
                nombre: usuario.nombre,
                email: usuario.email,
                membresiaActiva:
                    membresia && cooperativa && rol
                        ? {
                              cooperativaId: cooperativa.id,
                              cooperativaNombre: cooperativa.nombre,
                              rol,
                          }
                        : null,
            };
        },

        async usuarioActivo(usuarioId): Promise<boolean> {
            return datos.usuarios.some(
                (item) => item.id === usuarioId && item.activo,
            );
        },

        async clienteIdPorUsuario(usuarioId): Promise<number | null> {
            return (
                datos.clientes.find((item) => item.usuario_id === usuarioId)?.id ?? null
            );
        },

        async membresiasActivas(usuarioId): Promise<MembresiaActiva[]> {
            return datos.cooperativa_usuarios
                .filter((item) => item.usuario_id === usuarioId && item.activo)
                .map((item) => ({
                    cooperativa_id: item.cooperativa_id,
                    usuario_id: item.usuario_id,
                    rol: item.rol,
                    activo: true,
                }));
        },

        async crearSesionRefresh(usuarioId, hashToken, expiraEn): Promise<void> {
            sesiones.set(hashToken, {
                usuarioId,
                expiraEn: expiraEn.getTime(),
            });
        },

        async rotarSesionRefresh(
            hashOriginal,
            hashNuevo,
            expiraEn,
        ): Promise<number | null> {
            const sesion = sesiones.get(hashOriginal);
            sesiones.delete(hashOriginal);
            if (
                !sesion ||
                sesion.expiraEn <= Date.now() ||
                !datos.usuarios.some(
                    (usuario) => usuario.id === sesion.usuarioId && usuario.activo,
                )
            ) {
                return null;
            }

            sesiones.set(hashNuevo, {
                usuarioId: sesion.usuarioId,
                expiraEn: expiraEn.getTime(),
            });
            return sesion.usuarioId;
        },

        async revocarSesionRefresh(hashToken): Promise<void> {
            sesiones.delete(hashToken);
        },
    };
}
