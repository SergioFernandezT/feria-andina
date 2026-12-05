export interface UsuarioSesion {
    id: number;
    nombre: string;
    email: string;
    activo: boolean;
}

export interface CredencialesEncontradas {
    usuario: UsuarioSesion | null;
    hashContrasena: string | null;
    hashComparacion: string | null;
}

export interface MembresiaActiva {
    cooperativa_id: number;
    cooperativa_nombre?: string;
    usuario_id: number;
    rol: string;
    activo: true;
}

export interface PerfilAutenticado {
    id: number;
    nombre: string;
    email: string;
    membresiaActiva: {
        cooperativaId: number;
        cooperativaNombre: string;
        rol: 'admin' | 'vendedor';
    } | null;
}

export interface RepositorioAutenticacion {
    buscarCredenciales(email: string): Promise<CredencialesEncontradas>;
    obtenerPerfil(usuarioId: number): Promise<PerfilAutenticado | null>;
    usuarioActivo(usuarioId: number): Promise<boolean>;
    clienteIdPorUsuario(usuarioId: number): Promise<number | null>;
    membresiasActivas(usuarioId: number): Promise<MembresiaActiva[]>;
    crearSesionRefresh(usuarioId: number, hashToken: string, expiraEn: Date): Promise<void>;
    rotarSesionRefresh(
        hashOriginal: string,
        hashNuevo: string,
        expiraEn: Date,
    ): Promise<number | null>;
    revocarSesionRefresh(hashToken: string): Promise<void>;
}
