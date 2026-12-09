name: debug-error
description: Analiza un error con su stack trace y propone un fix validado con un test.
Usar cuando falla un test o aparece un error en ejecución.
-
# Debug de un error
Rol: dev senior de Feria Andina (ver AGENTS.md).
1. Pedí el mensaje de error, el stack trace y el archivo involucrado si no están.
2. Proponé las causas posibles, de más a menos probable.
3. Para la más probable, escribí primero un test que la reproduzca.
4. Recién después proponé el fix, sin cambiar firmas públicas.
Formato: causas en lista, test y fix en bloques de código separados.