import { describe, expect, it, vi } from "vitest";
import {
    crearHashContrasena,
    crearTokenAcceso,
    DURACION_TOKEN_ACCESO_SEGUNDOS,
    verificarHashContrasena,
    verificarTokenAcceso
} from "./seguridad";

const SECRETO_PRUEBA = "secreto-de-prueba-para-autenticacion-32-bytes";

describe("seguridad de autenticación", () => {
    it("verifica contraseñas usando un hash con salt", async () => {
        const hash = await crearHashContrasena("clave-de-prueba");

        expect(hash).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
        await expect(verificarHashContrasena("clave-de-prueba", hash)).resolves.toBe(true);
        await expect(verificarHashContrasena("otra-clave", hash)).resolves.toBe(false);
    });

    it("rechaza hashes con formato inválido", async () => {
        await expect(verificarHashContrasena("clave", "hash-invalido")).resolves.toBe(false);
    });

    it("crea y verifica tokens de acceso firmados", () => {
        const token = crearTokenAcceso(42, SECRETO_PRUEBA);

        expect(verificarTokenAcceso(token, SECRETO_PRUEBA)).toBe(42);
        expect(verificarTokenAcceso(`${token.split(".").slice(0, 2).join(".")}.invalid`, SECRETO_PRUEBA))
            .toBeNull();
        expect(verificarTokenAcceso(token, "secreto-corto")).toBeNull();
    });

    it("rechaza tokens de acceso vencidos", () => {
        vi.useFakeTimers();

        try {
            const ahora = new Date("2026-12-04T12:00:00Z");
            vi.setSystemTime(ahora);
            const token = crearTokenAcceso(42, SECRETO_PRUEBA);

            vi.setSystemTime(new Date(ahora.getTime() + (DURACION_TOKEN_ACCESO_SEGUNDOS + 1) * 1000));
            expect(verificarTokenAcceso(token, SECRETO_PRUEBA)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it("rechaza secretos de firma demasiado cortos", () => {
        expect(() => crearTokenAcceso(42, "secreto-corto")).toThrow(
            "AUTH_JWT_SECRET debe tener al menos 32 bytes"
        );
    });
});
