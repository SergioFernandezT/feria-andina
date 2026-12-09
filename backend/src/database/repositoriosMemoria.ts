import type { RepositorioPedidos } from '../pedidos/repositorio';
import { crearRepositorioPedidos } from '../pedidos/repositorio';
import type { RepositorioProductos } from '../productos/repositorio';
import { crearRepositorioProductos } from '../productos/repositorio';
import { crearRepositorioVentas } from '../ventas/repositorio';
import { crearRepositorioAutenticacionMemoria } from '../autenticacion/repositorioMemoria';
import type { DatosAplicacion } from './modelos';
import { crearRepositorioDatos } from './repositorioDatos';
import type { RepositoriosAplicacion } from './repositoriosAplicacion';

type GuardarDatos = (datos: DatosAplicacion) => Promise<void>;

export function crearRepositoriosMemoria(
    datos: DatosAplicacion,
    guardar: GuardarDatos = async () => undefined,
): RepositoriosAplicacion {
    const repositorioDatos = crearRepositorioDatos(datos, guardar);
    return {
        autenticacion: crearRepositorioAutenticacionMemoria(datos),
        productos: crearRepositorioProductos(repositorioDatos),
        pedidos: crearRepositorioPedidos(repositorioDatos),
        ventas: crearRepositorioVentas(repositorioDatos),
    };
}
