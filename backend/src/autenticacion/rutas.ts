import { randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import {
    crearTokenAcceso,
    DURACION_TOKEN_ACCESO_SEGUNDOS,
    hashearTokenRefresh,
    verificarHashContrasena,
    verificarTokenAcceso
} from "./seguridad";
import type {
    PerfilAutenticado,
    RepositorioAutenticacion,
    UsuarioSesion
} from "./repositorio";

export type UsuarioAutenticado = PerfilAutenticado;

interface CuerpoLogin {
    email: string;
    contrasena: string;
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

export function crearRouterAutenticacion(
    repositorio: RepositorioAutenticacion,
    secretoJwt: string
): Router {
    const router = Router();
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

        const credenciales = await repositorio.buscarCredenciales(cuerpo.email);
        const hashComparacion =
            credenciales.hashComparacion ?? credenciales.hashContrasena;
        const contrasenaValida = hashComparacion
            ? await verificarHashContrasena(cuerpo.contrasena, hashComparacion)
            : false;

        if (
            !credenciales.usuario ||
            !credenciales.usuario.activo ||
            !credenciales.hashContrasena ||
            !contrasenaValida
        ) {
            return res.status(401).json({ error: "Credenciales inválidas" });
        }

        return responderSesion(
            res,
            credenciales.usuario,
            repositorio,
            secretoJwt,
            opcionesCookie
        );
    });

    router.post("/refresh", async (req, res) => {
        const token = leerCookie(req, NOMBRE_COOKIE_REFRESH);
        if (!token) {
            return res.status(401).json({ error: "Sesión inválida o vencida" });
        }

        const tokenNuevo = randomBytes(32).toString("base64url");
        const hashNuevo = hashearTokenRefresh(tokenNuevo);
        const usuarioId = await repositorio.rotarSesionRefresh(
            hashearTokenRefresh(token),
            hashNuevo,
            new Date(Date.now() + DURACION_REFRESH_MS)
        );
        if (!usuarioId) {
            res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
            return res.status(401).json({ error: "Sesión inválida o vencida" });
        }

        return responderSesionPreparada(
            res,
            usuarioId,
            tokenNuevo,
            repositorio,
            secretoJwt,
            opcionesCookie
        );
    });

    router.post("/logout", async (req, res) => {
        const token = leerCookie(req, NOMBRE_COOKIE_REFRESH);
        if (token) {
            await repositorio.revocarSesionRefresh(hashearTokenRefresh(token));
        }

        res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
        return res.status(204).end();
    });

    router.get("/me", async (req, res) => {
        const token = leerTokenBearer(req);
        const usuarioId = token ? verificarTokenAcceso(token, secretoJwt) : null;
        const usuario = usuarioId
            ? await repositorio.obtenerPerfil(usuarioId)
            : null;

        if (!usuario) {
            return res.status(401).json({ error: "Autenticación requerida" });
        }

        return res.json(usuario);
    });

    return router;
}

async function responderSesion(
    res: Response,
    usuario: UsuarioSesion,
    repositorio: RepositorioAutenticacion,
    secretoJwt: string,
    opcionesCookie: OpcionesCookieRefresh
) : Promise<Response> {
    const tokenRefresh = randomBytes(32).toString("base64url");
    const hashToken = hashearTokenRefresh(tokenRefresh);
    await repositorio.crearSesionRefresh(
        usuario.id,
        hashToken,
        new Date(Date.now() + DURACION_REFRESH_MS)
    );
    return responderSesionPreparada(
        res,
        usuario.id,
        tokenRefresh,
        repositorio,
        secretoJwt,
        opcionesCookie
    );
}

async function responderSesionPreparada(
    res: Response,
    usuarioId: number,
    tokenRefresh: string,
    repositorio: RepositorioAutenticacion,
    secretoJwt: string,
    opcionesCookie: OpcionesCookieRefresh
): Promise<Response> {
    const usuario = await repositorio.obtenerPerfil(usuarioId);
    if (!usuario) {
        await repositorio.revocarSesionRefresh(hashearTokenRefresh(tokenRefresh));
        res.clearCookie(NOMBRE_COOKIE_REFRESH, opcionesCookie);
        return res.status(401).json({ error: "Autenticación requerida" });
    }

    res.cookie(NOMBRE_COOKIE_REFRESH, tokenRefresh, {
        ...opcionesCookie,
        maxAge: DURACION_REFRESH_MS
    });

    return res.json({
        accessToken: crearTokenAcceso(usuario.id, secretoJwt),
        tokenType: "Bearer",
        expiresIn: DURACION_TOKEN_ACCESO_SEGUNDOS,
        usuario
    });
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
