import { rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { DatosAplicacion } from './modelos';

const RUTA_DATOS = resolve(process.cwd(), 'src', 'database', 'db.json');
const RUTA_TEMPORAL = `${RUTA_DATOS}.tmp`;

export async function guardarDatos(datos: DatosAplicacion): Promise<void> {
    const contenido = `${JSON.stringify(datos, null, 4)}\n`;
    await writeFile(RUTA_TEMPORAL, contenido, 'utf8');
    await rename(RUTA_TEMPORAL, RUTA_DATOS);
}
