import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { UsuarioAutenticado } from "./autenticacionApi"

interface EstadoAutenticacion {
  accessToken: string | null
  usuario: UsuarioAutenticado | null
  inicializando: boolean
}

interface SesionActiva {
  accessToken: string
  usuario: UsuarioAutenticado
}

const estadoInicial: EstadoAutenticacion = {
  accessToken: null,
  usuario: null,
  inicializando: true,
}

export const autenticacionSlice = createSlice({
  name: "autenticacion",
  initialState: estadoInicial,
  reducers: {
    sesionIniciada(state, action: PayloadAction<SesionActiva>) {
      state.accessToken = action.payload.accessToken
      state.usuario = action.payload.usuario
      state.inicializando = false
    },
    sesionCerrada(state) {
      state.accessToken = null
      state.usuario = null
      state.inicializando = false
    },
    restauracionFinalizada(state) {
      state.inicializando = false
    },
  },
})

export const { restauracionFinalizada, sesionCerrada, sesionIniciada } =
  autenticacionSlice.actions

