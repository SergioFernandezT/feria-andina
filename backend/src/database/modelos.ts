export interface CooperativaDato {
    id: number;
    nombre: string;
    creada_en: string;
}

export interface UsuarioDato {
    id: number;
    nombre: string;
    email: string;
    activo: boolean;
    creado_en: string;
}

export interface CredencialDato {
    usuario_id: number;
    hash_contrasena: string;
}

export interface MembresiaDato {
    cooperativa_id: number;
    usuario_id: number;
    rol: string;
    activo: boolean;
}

export interface ClienteDato {
    id: number;
    usuario_id: number;
    telefono: string | null;
    creado_en: string;
}

export interface ProductoDato {
    id: number;
    cooperativa_id: number;
    sku: string | null;
    nombre: string;
    descripcion: string | null;
    precio: number;
    activo: boolean;
    creado_en: string;
}

export interface ExistenciaDato {
    cooperativa_id: number;
    producto_id: number;
    cantidad: number;
}

export interface DatosAplicacion {
    cooperativas: CooperativaDato[];
    usuarios: UsuarioDato[];
    cooperativa_usuarios: MembresiaDato[];
    credenciales_usuario: CredencialDato[];
    clientes: ClienteDato[];
    productos: ProductoDato[];
    existencias: ExistenciaDato[];
}
