import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearAplicacion } from "../aplicacion";
import baseDatos from "../database/db.json";
import { crearRepositoriosMemoria } from "../database/repositoriosMemoria";

const SECRETO_PRUEBA = "secreto-de-prueba-para-autenticacion-32-bytes";
const EMAIL_DEMO = "demo@feria-andina.test";
const CONTRASENA_DEMO = "AndinaDemo-2026!";

let servidor: Server;
let urlBase: string;

beforeAll(async () => {
    servidor = createServer(
        crearAplicacion(SECRETO_PRUEBA, crearRepositoriosMemoria(baseDatos)),
    );

    await new Promise<void>((resolve, reject) => {
        servidor.once("error", reject);
        servidor.listen(0, "127.0.0.1", resolve);
    });

    const direccion = servidor.address();
    if (!direccion || typeof direccion === "string") {
        throw new Error("No se pudo iniciar el servidor de pruebas");
    }

    urlBase = `http://127.0.0.1:${direccion.port}`;
});

afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
        servidor.close((error) => {
            if (error) {
                reject(error);
                return;
            }

            resolve();
        });
    });
});

function iniciarSesion(cuerpo: unknown): Promise<Response> {
    return fetch(`${urlBase}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cuerpo)
    });
}

function obtenerCookieRefresh(respuesta: Response): string {
    const cookie = respuesta.headers.get("set-cookie")?.split(";")[0];
    if (!cookie) {
        throw new Error("La respuesta no incluyó la cookie refresh");
    }

    return cookie;
}

describe("rutas de autenticación", () => {
    it("valida el cuerpo del login", async () => {
        const respuesta = await iniciarSesion({ email: "no-es-email", contrasena: "" });

        expect(respuesta.status).toBe(400);
        await expect(respuesta.json()).resolves.toEqual({ error: "Email o contraseña inválidos" });
    });

    it("rechaza credenciales incorrectas", async () => {
        const respuesta = await iniciarSesion({
            email: EMAIL_DEMO,
            contrasena: "incorrecta"
        });

        expect(respuesta.status).toBe(401);
        await expect(respuesta.json()).resolves.toEqual({ error: "Credenciales inválidas" });
    });

    it("inicia sesión y entrega un token de acceso y perfil público", async () => {
        const respuesta = await iniciarSesion({
            email: EMAIL_DEMO,
            contrasena: CONTRASENA_DEMO
        });
        const cuerpo = await respuesta.json() as {
            accessToken: string;
            tokenType: string;
            expiresIn: number;
            usuario: {
                id: number;
                nombre: string;
                email: string;
                membresiaActiva: {
                    cooperativaId: number;
                    cooperativaNombre: string;
                    rol: string;
                } | null;
            };
        };

        expect(respuesta.status).toBe(200);
        expect(cuerpo).toMatchObject({
            tokenType: "Bearer",
            expiresIn: 900,
            usuario: {
                id: 4,
                email: EMAIL_DEMO,
                membresiaActiva: {
                    cooperativaId: 2,
                    cooperativaNombre: "Cooperativa Miel del Norte",
                    rol: "vendedor"
                }
            }
        });
        expect(respuesta.headers.get("set-cookie")).toMatch(/httponly/i);

        const perfil = await fetch(`${urlBase}/api/auth/me`, {
            headers: { authorization: `Bearer ${cuerpo.accessToken}` }
        });

        expect(perfil.status).toBe(200);
        await expect(perfil.json()).resolves.toEqual(cuerpo.usuario);
    });

    it("devuelve membresia nula para un comprador sin cooperativa", async () => {
        const respuesta = await iniciarSesion({
            email: "comprador@feria-andina.test",
            contrasena: "CompradorDemo-2026!"
        });
        const cuerpo = await respuesta.json() as {
            usuario: { membresiaActiva: unknown };
        };

        expect(respuesta.status).toBe(200);
        expect(cuerpo.usuario.membresiaActiva).toBeNull();
    });

    it("rota el token refresh y rechaza su reutilización", async () => {
        const login = await iniciarSesion({ email: EMAIL_DEMO, contrasena: CONTRASENA_DEMO });
        const cookieOriginal = obtenerCookieRefresh(login);
        const refresh = await fetch(`${urlBase}/api/auth/refresh`, {
            method: "POST",
            headers: { cookie: cookieOriginal }
        });

        expect(refresh.status).toBe(200);
        expect(obtenerCookieRefresh(refresh)).not.toBe(cookieOriginal);

        const reutilizacion = await fetch(`${urlBase}/api/auth/refresh`, {
            method: "POST",
            headers: { cookie: cookieOriginal }
        });
        expect(reutilizacion.status).toBe(401);
    });

    it("invalida la sesión refresh al cerrar sesión", async () => {
        const login = await iniciarSesion({ email: EMAIL_DEMO, contrasena: CONTRASENA_DEMO });
        const cookie = obtenerCookieRefresh(login);
        const logout = await fetch(`${urlBase}/api/auth/logout`, {
            method: "POST",
            headers: { cookie }
        });

        expect(logout.status).toBe(204);

        const refresh = await fetch(`${urlBase}/api/auth/refresh`, {
            method: "POST",
            headers: { cookie }
        });
        expect(refresh.status).toBe(401);
    });
});