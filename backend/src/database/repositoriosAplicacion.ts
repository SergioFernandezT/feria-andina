import type { RepositorioAutenticacion } from '../autenticacion/repositorio';
import type { RepositorioPedidos } from '../pedidos/repositorio';
import type { RepositorioProductos } from '../productos/repositorio';

export interface RepositoriosAplicacion {
    autenticacion: RepositorioAutenticacion;
    pedidos: RepositorioPedidos;
    productos: RepositorioProductos;
}
