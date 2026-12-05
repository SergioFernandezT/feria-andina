import { randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import {
    crearTokenAcceso,
    DURACION_TOKEN_ACCESO_SEGUNDOS,
    hashearTokenRefresh,
    verificarHashContrasena,
    verificarTokenAcceso
} from "./seguridad";

export interface UsuarioAutenticado {
    id: number;
    nombre: string;
    email: string;
    membresiaActiva: {
        cooperativaId: number;
        cooperativaNombre: string;
        rol: "admin" | "vendedor";
    } | null;
}

interface UsuarioRegistro {
    id: number;
    nombre: string;
    email: string;
    activo: boolean;
}

interface CredencialUsuario {
    usuario_id: number;
    hash_contrasena: string;
}

export interface DatosAutenticacion {
    usuarios: UsuarioRegistro[];
    credenciales_usuario: CredencialUsuario[];
    cooperativas: { id: number; nombre: string }[];
    cooperativa_usuarios: {
        cooperativa_id: number;
        usuario_id: number;
        rol: string;
        activo: boolean;
    }[];
}

interface CuerpoLogin {
    email: string;
    contrasena: string;
}

interface SesionRefresh {
    usuarioId: number;
    expiraEn: number;
}

interface OpcionesCookieRefresh {
    httpOnly: boolean;
    secure: boolean;
    sameSite: "lax";
    path: string;
}

const NOMBRE_COOKIE_REFRESH = "refreshToken";
const DURACION_REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function crearRouterAutenticacion(datos: DatosAutenticacion, secretoJwt: string): Router {
    const router = Router();
    const sesiones = new Map<string, SesionRefresh>();
    const opcionesCookie = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: "/api/auth"
    };

    router.post("/login", async (req, res) => {
        const cuerpo: unknown = req.body;
        if (!esCuerpoLogin(cuerpo)) {
            return res.status(400).json({ error: "Email o contraseña inválidos" });
        }

        const usuario = await autenticarUsuario(datos, cuerpo.email, cuerpo.contrasena);
        if (!usuario) {
            return res.status(401).json({ error: "Credenciales inválidas" });
        }

        return responderSesion(res, usuario, datos, sesiones, secretoJwt, opcionesCookie);
    });

    router.post("/refresh", (req, res) => {
        const token = leerCookie(req, NOMBRE_COOKIE_REFRESH);
        if (!token) {
            return res.status(401).json({ error: "Sesión inválida o vencida" });
        }

        const hashToken = hashearTokenRefresh(token);
        const sesion = sesiones.get(hashToken);
        if (!sesion || sesion.expiraEn <= Date.now()) {
            sesiones.delete(hashToken);
            res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
            return res.status(401).json({ error: "Sesión inválida o vencida" });
        }

        const usuario = datos.usuarios.find((item) => item.id === sesion.usuarioId && item.activo);
        sesiones.delete(hashToken);
        if (!usuario) {
            res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
            return res.status(401).json({ error: "Sesión inválida o vencida" });
        }

        return responderSesion(res, usuario, datos, sesiones, secretoJwt, opcionesCookie);
    });

    router.post("/logout", (req, res) => {
        const token = leerCookie(req, NOMBRE_COOKIE_REFRESH);
        if (token) {
            sesiones.delete(hashearTokenRefresh(token));
        }

        res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
        return res.status(204).end();
    });

    router.get("/me", (req, res) => {
        const token = leerTokenBearer(req);
        const usuarioId = token ? verificarTokenAcceso(token, secretoJwt) : null;
        const usuario = usuarioId
            ? datos.usuarios.find((item) => item.id === usuarioId && item.activo)
            : undefined;

        if (!usuario) {
            return res.status(401).json({ error: "Autenticación requerida" });
        }

        return res.json(perfilPublico(usuario, datos));
    });

    return router;
}

async function autenticarUsuario(
    datos: DatosAutenticacion,
    email: string,
    contrasena: string
): Promise<UsuarioRegistro | null> {
    const emailNormalizado = email.trim().toLowerCase();
    const usuario = datos.usuarios.find((item) => item.email.trim().toLowerCase() === emailNormalizado);
    const credencial = usuario
        ? datos.credenciales_usuario.find((item) => item.usuario_id === usuario.id)
        : undefined;
    const hashComparacion = credencial?.hash_contrasena ?? datos.credenciales_usuario[0]?.hash_contrasena;
    const contrasenaValida = hashComparacion
        ? await verificarHashContrasena(contrasena, hashComparacion)
        : false;

    if (!usuario || !usuario.activo || !credencial || !contrasenaValida) {
        return null;
    }

    return usuario;
}

function responderSesion(
    res: Response,
    usuario: UsuarioRegistro,
    datos: DatosAutenticacion,
    sesiones: Map<string, SesionRefresh>,
    secretoJwt: string,
    opcionesCookie: OpcionesCookieRefresh
) {
    const ahora = Date.now();
    for (const [hash, sesion] of sesiones) {
        if (sesion.expiraEn <= ahora) {
            sesiones.delete(hash);
        }
    }

    const tokenRefresh = randomBytes(32).toString("base64url");
    sesiones.set(hashearTokenRefresh(tokenRefresh), {
        usuarioId: usuario.id,
        expiraEn: ahora + DURACION_REFRESH_MS
    });
    res.cookie(NOMBRE_COOKIE_REFRESH, tokenRefresh, {
        ...opcionesCookie,
        maxAge: DURACION_REFRESH_MS
    });

    return res.json({
        accessToken: crearTokenAcceso(usuario.id, secretoJwt),
        tokenType: "Bearer",
        expiresIn: DURACION_TOKEN_ACCESO_SEGUNDOS,
        usuario: perfilPublico(usuario, datos)
    });
}

function perfilPublico(
    usuario: UsuarioRegistro,
    datos: DatosAutenticacion
): UsuarioAutenticado {
    const membresias = datos.cooperativa_usuarios.filter(
        (item) => item.usuario_id === usuario.id && item.activo
    );
    const membresia = membresias.length === 1 ? membresias[0] : undefined;
    const cooperativa = membresia
        ? datos.cooperativas.find((item) => item.id === membresia.cooperativa_id)
        : undefined;
    const rol =
        membresia?.rol === "admin" || membresia?.rol === "vendedor"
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
                      rol
                  }
                : null
    };
}

function esCuerpoLogin(valor: unknown): valor is CuerpoLogin {
    if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
        return false;
    }

    if (!("email" in valor) || !("contrasena" in valor)) {
        return false;
    }

    return (
        typeof valor.email === "string" &&
        valor.email.length <= 254 &&
        EMAIL_VALIDO.test(valor.email.trim()) &&
        typeof valor.contrasena === "string" &&
        valor.contrasena.length > 0 &&
        valor.contrasena.length <= 128
    );
}

function leerCookie(req: Request, nombre: string): string | null {
    const cookies = req.headers.cookie;
    if (!cookies) {
        return null;
    }

    for (const cookie of cookies.split(";")) {
        const separador = cookie.indexOf("=");
        if (separador < 0 || cookie.slice(0, separador).trim() !== nombre) {
            continue;
        }

        return cookie.slice(separador + 1).trim() || null;
    }

    return null;
}

function leerTokenBearer(req: Request): string | null {
    const autorizacion = req.get("authorization");
    const coincidencia = autorizacion?.match(/^Bearer ([^\s]+)$/i);
    return coincidencia?.[1] ?? null;
}
