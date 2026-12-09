import type { Pool } from 'pg';
import { crearRepositorioAutenticacionPostgres } from '../autenticacion/repositorioPostgres';
import { crearRepositorioPedidosPostgres } from '../pedidos/repositorioPostgres';
import { crearRepositorioProductosPostgres } from '../productos/repositorioPostgres';
import { crearRepositorioVentasPostgres } from '../ventas/repositorioPostgres';
import type { RepositoriosAplicacion } from './repositoriosAplicacion';

export function crearRepositoriosPostgres(pool: Pool): RepositoriosAplicacion {
    return {
        autenticacion: crearRepositorioAutenticacionPostgres(pool),
        pedidos: crearRepositorioPedidosPostgres(pool),
        productos: crearRepositorioProductosPostgres(pool),
        ventas: crearRepositorioVentasPostgres(pool),
    };
}
