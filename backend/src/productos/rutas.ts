import { Request, Response, Router } from 'express';
import { obtenerProductoPorId } from './repositorio';

export const rutasProductos = Router();

rutasProductos.get('/:productoId', (req: Request<{ productoId: string }>, res: Response) => {
    const productoIdTexto = req.params.productoId;

    if (!/^[1-9]\d*$/.test(productoIdTexto)) {
        return res.status(400).json({ error: 'ID de producto inválido' });
    }

    const productoId = Number(productoIdTexto);

    if (!Number.isSafeInteger(productoId)) {
        return res.status(400).json({ error: 'ID de producto inválido' });
    }

    const producto = obtenerProductoPorId(productoId);

    if (!producto) {
        return res.status(404).json({ error: 'Producto no encontrado' });
    }

    return res.status(200).json(producto);
});
