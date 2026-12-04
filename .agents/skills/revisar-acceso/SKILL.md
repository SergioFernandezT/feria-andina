---
name: revisar-acceso
description: Revisa que cada cooperativa solo vea y modifique lo suyo. Usar cuando se cree o cambie un endpoint o una consulta.
---

# Revisar acceso

> Skill de ejemplo. Adáptenla a su código; solo cuenta si la usan en el proyecto.

1. Listá los endpoints que cambian en el diff contra `main`.
2. En cada uno, indicá de dónde sale la cooperativa: tiene que ser del usuario autenticado, nunca del body ni de la query.
3. Revisá que cada lectura y escritura de datos privados filtre por esa cooperativa.
4. Proponé un test en el que una cooperativa intente acceder a datos de otra.
5. Informá archivo y línea de cada problema. Si no podés comprobar algo, decilo.
