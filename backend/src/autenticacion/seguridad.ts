import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const DURACION_TOKEN_ACCESO_SEGUNDOS = 15 * 60;

const LONGITUD_SALT = 16;
const LONGITUD_HASH = 64;

export async function crearHashContrasena(contrasena: string): Promise<string> {
    const salt = randomBytes(LONGITUD_SALT);
    const hash = await derivarHashContrasena(contrasena, salt);

    return `scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verificarHashContrasena(contrasena: string, hashGuardado: string): Promise<boolean> {
    const [algoritmo, saltCodificado, hashCodificado, ...resto] = hashGuardado.split("$");

    if (algoritmo !== "scrypt" || !saltCodificado || !hashCodificado || resto.length > 0) {
        return false;
    }

    const salt = Buffer.from(saltCodificado, "base64url");
    const hashEsperado = Buffer.from(hashCodificado, "base64url");

    if (
        salt.length !== LONGITUD_SALT ||
        hashEsperado.length !== LONGITUD_HASH ||
        salt.toString("base64url") !== saltCodificado ||
        hashEsperado.toString("base64url") !== hashCodificado
    ) {
        return false;
    }

    const hashCalculado = await derivarHashContrasena(contrasena, salt);
    return timingSafeEqual(hashCalculado, hashEsperado);
}

export function crearTokenAcceso(usuarioId: number, secretoJwt: string): string {
    validarSecretoJwt(secretoJwt);

    if (!Number.isSafeInteger(usuarioId) || usuarioId < 1) {
        throw new Error("ID de usuario inválido");
    }

    const ahora = Math.floor(Date.now() / 1000);
    const encabezado = codificarJson({ alg: "HS256", typ: "JWT" });
    const carga = codificarJson({
        sub: String(usuarioId),
        iat: ahora,
        exp: ahora + DURACION_TOKEN_ACCESO_SEGUNDOS
    });
    const contenidoFirmado = `${encabezado}.${carga}`;
    const firma = createHmac("sha256", secretoJwt).update(contenidoFirmado).digest("base64url");

    return `${contenidoFirmado}.${firma}`;
}

export function verificarTokenAcceso(token: string, secretoJwt: string): number | null {
    if (Buffer.byteLength(secretoJwt, "utf8") < 32) {
        return null;
    }

    const partes = token.split(".");
    if (partes.length !== 3 || partes.some((parte) => !/^[A-Za-z0-9_-]+$/.test(parte))) {
        return null;
    }

    const [encabezadoCodificado, cargaCodificada, firmaCodificada] = partes;
    const contenidoFirmado = `${encabezadoCodificado}.${cargaCodificada}`;
    const firmaEsperada = createHmac("sha256", secretoJwt).update(contenidoFirmado).digest();
    const firmaRecibida = Buffer.from(firmaCodificada, "base64url");

    if (
        firmaRecibida.length !== firmaEsperada.length ||
        firmaRecibida.toString("base64url") !== firmaCodificada ||
        !timingSafeEqual(firmaRecibida, firmaEsperada)
    ) {
        return null;
    }

    const encabezado = decodificarJson(encabezadoCodificado);
    const carga = decodificarJson(cargaCodificada);

    if (!esRegistro(encabezado) || encabezado.alg !== "HS256" || !esCargaToken(carga)) {
        return null;
    }

    const usuarioId = Number(carga.sub);
    const ahora = Math.floor(Date.now() / 1000);

    if (
        !Number.isSafeInteger(usuarioId) ||
        usuarioId < 1 ||
        carga.exp <= ahora ||
        carga.iat > ahora + 60
    ) {
        return null;
    }

    return usuarioId;
}

export function hashearTokenRefresh(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

function validarSecretoJwt(secretoJwt: string): void {
    if (Buffer.byteLength(secretoJwt, "utf8") < 32) {
        throw new Error("AUTH_JWT_SECRET debe tener al menos 32 bytes");
    }
}

function derivarHashContrasena(contrasena: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(
            contrasena,
            salt,
            LONGITUD_HASH,
            { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
            (error, hash) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(hash);
            }
        );
    });
}

function codificarJson(valor: object): string {
    return Buffer.from(JSON.stringify(valor)).toString("base64url");
}

function decodificarJson(valor: string): unknown {
    try {
        return JSON.parse(Buffer.from(valor, "base64url").toString("utf8")) as unknown;
    } catch {
        return null;
    }
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
    return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esCargaToken(valor: unknown): valor is { sub: string; iat: number; exp: number } {
    return (
        esRegistro(valor) &&
        typeof valor.sub === "string" &&
        /^[1-9]\d*$/.test(valor.sub) &&
        typeof valor.iat === "number" &&
        Number.isSafeInteger(valor.iat) &&
        typeof valor.exp === "number" &&
        Number.isSafeInteger(valor.exp)
    );
}
