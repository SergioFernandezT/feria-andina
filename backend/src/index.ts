import { crearAplicacion } from './aplicacion';

const PORT = 3000;
const secretoJwt = process.env.AUTH_JWT_SECRET;

if (!secretoJwt) {
    throw new Error('Falta configurar AUTH_JWT_SECRET en el entorno');
}

const aplicacion = crearAplicacion(secretoJwt);

aplicacion.listen(PORT, () => {
    console.log(`Servidor en http://localhost:${PORT}`);
});
