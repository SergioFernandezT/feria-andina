import { Pool, type PoolClient } from 'pg';

export function crearPoolPostgres(
    connectionString = process.env.DATABASE_URL,
): Pool {
    if (!connectionString) {
        throw new Error('Falta configurar DATABASE_URL en el entorno');
    }

    return new Pool({
        connectionString,
        options: '-c search_path=feria_andina',
        max: 10,
        connectionTimeoutMillis: 10_000,
        idleTimeoutMillis: 30_000,
    });
}

export async function verificarConexionPostgres(pool: Pool): Promise<void> {
    await pool.query('SELECT 1');
    const resultado = await pool.query<{ tabla: string | null }>(
        `SELECT to_regclass('feria_andina.sesiones_refresh')::text AS tabla`,
    );
    if (!resultado.rows[0]?.tabla) {
        throw new Error(
            'No existe feria_andina.sesiones_refresh; aplicá src/database/migrations/001_sesiones_refresh.sql',
        );
    }
}

export async function ejecutarTransaccion<T>(
    pool: Pool,
    operacion: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
    const cliente = await pool.connect();
    try {
        await cliente.query('BEGIN');
        const resultado = await operacion(cliente);
        await cliente.query('COMMIT');
        return resultado;
    } catch (error) {
        try {
            await cliente.query('ROLLBACK');
        } catch (errorRollback) {
            console.error('Falló el rollback de una transacción PostgreSQL', errorRollback);
        }
        throw error;
    } finally {
        cliente.release();
    }
}

export function convertirNumeroSeguro(valor: string | number, campo: string): number {
    const numero = Number(valor);
    if (!Number.isSafeInteger(numero)) {
        throw new Error(`El valor de ${campo} excede el rango seguro de JavaScript`);
    }
    return numero;
}

export function convertirNumeroDecimal(valor: string | number): number {
    const numero = Number(valor);
    if (!Number.isFinite(numero)) {
        throw new Error('PostgreSQL devolvió un valor decimal inválido');
    }
    return numero;
}
