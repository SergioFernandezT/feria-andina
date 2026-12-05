import { describe, expect, it } from 'vitest';
import { crearPoolPostgres } from './postgres';

describe('configuración de PostgreSQL', () => {
    it('requiere una cadena de conexión', () => {
        expect(() => crearPoolPostgres('')).toThrow(
            'Falta configurar DATABASE_URL en el entorno',
        );
    });
});
