import type { RepositorioAutenticacion } from '../autenticacion/repositorio';
import type { RepositorioPedidos } from '../pedidos/repositorio';
import type { RepositorioProductos } from '../productos/repositorio';
import type { RepositorioVentas } from '../ventas/repositorio';

export interface RepositoriosAplicacion {
    autenticacion: RepositorioAutenticacion;
    pedidos: RepositorioPedidos;
    productos: RepositorioProductos;
    ventas: RepositorioVentas;
}
