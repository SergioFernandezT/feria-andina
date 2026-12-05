import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"

export type UsuarioAutenticado = {
  id: number
  nombre: string
  email: string
  membresiaActiva: {
    cooperativaId: number
    cooperativaNombre: string
    rol: "admin" | "vendedor"
  } | null
}

export type SesionAutenticacion = {
  accessToken: string
  tokenType: "Bearer"
  expiresIn: number
  usuario: UsuarioAutenticado
}

export type CredencialesLogin = {
  email: string
  contrasena: string
}

export const autenticacionApi = createApi({
  reducerPath: "autenticacionApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api/auth",
    credentials: "include",
  }),
  endpoints: build => ({
    iniciarSesion: build.mutation<SesionAutenticacion, CredencialesLogin>({
      query: cuerpo => ({
        url: "/login",
        method: "POST",
        body: cuerpo,
      }),
    }),
    refrescarSesion: build.mutation<SesionAutenticacion, void>({
      query: () => ({
        url: "/refresh",
        method: "POST",
      }),
    }),
    cerrarSesion: build.mutation<void, void>({
      query: () => ({
        url: "/logout",
        method: "POST",
      }),
    }),
    obtenerPerfil: build.query<UsuarioAutenticado, string>({
      query: accessToken => ({
        url: "/me",
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      }),
    }),
  }),
})

export const {
  useCerrarSesionMutation,
  useIniciarSesionMutation,
  useLazyObtenerPerfilQuery,
  useRefrescarSesionMutation,
} = autenticacionApi
