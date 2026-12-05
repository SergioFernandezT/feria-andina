import { crearAplicacion } from './aplicacion';
import { crearPoolPostgres, verificarConexionPostgres } from './database/postgres';
import { crearRepositoriosPostgres } from './database/repositoriosPostgres';

const PORT = 3000;

async function iniciarServidor(): Promise<void> {
    const secretoJwt = process.env.AUTH_JWT_SECRET;
    if (!secretoJwt) {
        throw new Error('Falta configurar AUTH_JWT_SECRET en el entorno');
    }

    const pool = crearPoolPostgres();
    try {
        await verificarConexionPostgres(pool);
        const aplicacion = crearAplicacion(
            secretoJwt,
            crearRepositoriosPostgres(pool),
        );
        const servidor = aplicacion.listen(PORT, () => {
            console.log(`Servidor en http://localhost:${PORT}`);
        });

        const cerrar = () => {
            servidor.close((error) => {
                if (error) {
                    console.error('Error al cerrar el servidor HTTP', error);
                    process.exitCode = 1;
                }

                void pool
                    .end()
                    .then(() => {
                        if (!error) {
                            console.log('Conexión PostgreSQL cerrada');
                        }
                    })
                    .catch((errorPool: unknown) => {
                        console.error('Error al cerrar el pool PostgreSQL', errorPool);
                        process.exitCode = 1;
                    });
            });
        };
        process.once('SIGINT', cerrar);
        process.once('SIGTERM', cerrar);
    } catch (error) {
        await pool.end();
        throw error;
    }
}

void iniciarServidor().catch((error: unknown) => {
    console.error('No se pudo iniciar el backend con PostgreSQL', error);
    process.exitCode = 1;
});
