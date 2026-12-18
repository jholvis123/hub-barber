import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { sesionApi } from "../../core/api/sesion";
import { useSalir, useSesion } from "../../core/consultas/use-sesion";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const etiquetaRol = { SUPERADMIN: "Superadministrador", DUENO: "Dueño", BARBERO: "Barbero", CAJERO: "Cajero" };

export function PaginaCuenta() {
  const { data: admin } = useSesion();
  const salir = useSalir();
  const navegar = useNavigate();

  return (
    <>
      <Encabezado titulo="Mi cuenta" subtitulo={admin ? `${admin.nombre} · ${admin.correo} · ${etiquetaRol[admin.rol]}` : undefined} />
      <div className="flex flex-col gap-5">
        <CambiarContrasena />
        <Tarjeta titulo="Sesiones" descripcion="Cierra tu sesión en este dispositivo o en todos los equipos.">
          <Boton variante="secundario" className="mr-2 mb-2" cargando={salir.isPending}
            onClick={() => void salir.mutateAsync(false).then(() => navegar("/entrar", { replace: true }), avisarError)}>
            Cerrar sesión
          </Boton>
          <ConfirmarAccion
            titulo="Cerrar sesión en todos los equipos"
            mensaje="Se cerrarán todas tus sesiones, incluida esta. Tendrás que volver a entrar."
            textoConfirmar="Cerrar todas"
            peligro
            alConfirmar={() => salir.mutateAsync(true).then(() => navegar("/entrar", { replace: true }), avisarError)}
          >
            {(abrir) => (
              <Boton variante="peligro" onClick={abrir}>
                Cerrar sesión en todos los equipos
              </Boton>
            )}
          </ConfirmarAccion>
        </Tarjeta>
      </div>
    </>
  );
}

export function CambiarContrasena() {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const cambiar = useMutation({ mutationFn: () => sesionApi.cambiarContrasena(actual, nueva) });
  const noCoincide = repetida.length > 0 && repetida !== nueva;
  const corta = nueva.length > 0 && nueva.length < 12;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (noCoincide || corta) return;
    cambiar.mutate(undefined, {
      onSuccess: ({ sesionesCerradas }) => {
        setActual("");
        setNueva("");
        setRepetida("");
        avisar(sesionesCerradas > 0 ? `Contraseña cambiada. Se cerraron ${sesionesCerradas} sesión(es) en otros equipos.` : "Contraseña cambiada");
      },
      onError: avisarError,
    });
  };

  return (
    <Tarjeta titulo="Cambiar contraseña" descripcion="Al cambiarla se cierran tus sesiones en otros equipos.">
      <form onSubmit={enviar} className="grid max-w-md gap-4">
        <Campo etiqueta="Contraseña actual" type="password" autoComplete="current-password" required value={actual} onChange={(e) => setActual(e.target.value)} />
        <Campo
          etiqueta="Nueva contraseña"
          type="password"
          autoComplete="new-password"
          required
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          error={corta ? "Mínimo 12 caracteres" : null}
          ayuda="Mínimo 12 caracteres. Una frase larga es más segura y fácil de recordar."
        />
        <Campo
          etiqueta="Repite la nueva contraseña"
          type="password"
          autoComplete="new-password"
          required
          value={repetida}
          onChange={(e) => setRepetida(e.target.value)}
          error={noCoincide ? "No coincide" : null}
        />
        <div>
          <Boton type="submit" cargando={cambiar.isPending} disabled={noCoincide || corta}>
            Cambiar contraseña
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
