import type { DatosAplicacion } from './modelos';

export type Cambio<T> = {
    resultado: T;
    datosSiguientes?: DatosAplicacion;
};

export interface RepositorioDatos {
    obtener(): DatosAplicacion;
    ejecutar<T>(mutacion: (datos: DatosAplicacion) => Promise<Cambio<T>>): Promise<T>;
}

type GuardarDatos = (datos: DatosAplicacion) => Promise<void>;

export function crearRepositorioDatos(
    datosIniciales: DatosAplicacion,
    guardar: GuardarDatos,
): RepositorioDatos {
    let datos = datosIniciales;
    let colaMutaciones: Promise<void> = Promise.resolve();

    return {
        obtener(): DatosAplicacion {
            return datos;
        },

        ejecutar<T>(
            mutacion: (actuales: DatosAplicacion) => Promise<Cambio<T>>,
        ): Promise<T> {
            const resultado = colaMutaciones.then(async () => {
                const cambio = await mutacion(datos);
                if (cambio.datosSiguientes) {
                    await guardar(cambio.datosSiguientes);
                    datos = cambio.datosSiguientes;
                }

                return cambio.resultado;
            });

            colaMutaciones = resultado.then(
                () => undefined,
                () => undefined,
            );

            return resultado;
        },
    };
}
