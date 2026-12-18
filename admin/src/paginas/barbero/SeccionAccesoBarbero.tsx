import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { accesoBarberoApi, rutaAccesoBarbero } from "../../core/api/acceso-barbero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

export function SeccionAccesoBarbero({ barberiaId, barberoId, perfilActivo }: {
  barberiaId: string;
  barberoId: string;
  perfilActivo: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const ruta = rutaAccesoBarbero(barberiaId, barberoId);
  const consulta = useQuery({ queryKey: ["acceso-barbero", ruta], queryFn: () => accesoBarberoApi.consultar(ruta) });
  const cliente = useQueryClient();
  const cambiarEstado = useMutation({
    mutationFn: (activo: boolean) => accesoBarberoApi.actualizar(ruta, { activo }),
    onSuccess: (resultado) => {
      cliente.setQueryData(["acceso-barbero", ruta], resultado);
      avisar(resultado.acceso?.activo ? "Acceso activado" : "Acceso desactivado. Se cerraron sus sesiones.");
    },
    onError: avisarError,
  });
  const acceso = consulta.data?.acceso;

  return (
    <Tarjeta titulo="Acceso al panel" descripcion="Dale una cuenta para que consulte sus propias citas y clientes del día.">
      {consulta.isPending ? <Cargando /> : consulta.isError ? (
        <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : (
        <div className="space-y-3">
          {acceso ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 break-all text-sm font-medium">{acceso.correo}</p>
                <Insignia tono={acceso.activo && perfilActivo ? "exito" : "neutro"}>
                  {!acceso.activo ? "Desactivado" : perfilActivo ? "Activo" : "Perfil desactivado"}
                </Insignia>
              </div>
              <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" disabled={cambiarEstado.isPending} onClick={() => setEditando(true)}>
                  Restablecer contraseña
                </Boton>
                <Boton variante={acceso.activo ? "peligro" : "secundario"} cargando={cambiarEstado.isPending}
                  onClick={() => cambiarEstado.mutate(!acceso.activo)}>
                  {acceso.activo ? "Desactivar acceso" : "Activar acceso"}
                </Boton>
              </div>
            </>
          ) : (
            <Boton onClick={() => setEditando(true)}>Crear acceso</Boton>
          )}
          {!perfilActivo && <p className="text-xs text-tinta-suave">El barbero no puede entrar mientras su ficha esté desactivada.</p>}
        </div>
      )}
      {editando && (
        <Dialogo abierto alCerrar={() => setEditando(false)} titulo={acceso ? "Restablecer contraseña" : "Crear acceso para el barbero"}>
          <FormularioAcceso ruta={ruta} correoActual={acceso?.correo} alCerrar={() => setEditando(false)} />
        </Dialogo>
      )}
    </Tarjeta>
  );
}

interface PropsFormularioAcceso {
  ruta: string;
  correoActual?: string;
  alCerrar: () => void;
  textoCancelar?: string;
}

export function FormularioAcceso({ ruta, correoActual, alCerrar, textoCancelar = "Cancelar" }: PropsFormularioAcceso) {
  const [mostrar, setMostrar] = useState(false);
  const ayudaId = useId();
  const cliente = useQueryClient();
  const guardar = useMutation({
    gcTime: 0,
    mutationFn: ({ correo, contrasena }: { correo: string; contrasena: string }) => correoActual
      ? accesoBarberoApi.actualizar(ruta, { contrasena })
      : accesoBarberoApi.crear(ruta, { correo, contrasena }),
    onSuccess: (resultado) => {
      cliente.setQueryData(["acceso-barbero", ruta], resultado);
      avisar(correoActual ? "Contraseña restablecida. Se cerraron sus sesiones." : "Acceso creado. El barbero puede entrar desde este mismo panel.");
    },
  });

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardar.isPending) return;
    const datos = new FormData(e.currentTarget);
    guardar.mutate(
      { correo: String(datos.get("correo") ?? ""), contrasena: String(datos.get("contrasena") ?? "") },
      { onSuccess: alCerrar },
    );
  }

  return (
    <form method="post" onSubmit={enviar} className="grid gap-4">
      {correoActual ? (
        <p className="break-all text-sm text-tinta-suave">Cuenta de {correoActual}. Se cerrarán sus sesiones abiertas.</p>
      ) : (
        <Campo etiqueta="Correo del barbero" name="correo" type="email" autoComplete="section-acceso-barbero username"
          required maxLength={254} spellCheck={false} autoFocus />
      )}
      <div className="grid gap-2">
        <Campo etiqueta={correoActual ? "Nueva contraseña" : "Contraseña inicial"} name="contrasena"
          type={mostrar ? "text" : "password"} autoComplete="section-acceso-barbero new-password"
          required minLength={12} maxLength={200} aria-describedby={ayudaId} autoFocus={Boolean(correoActual)} />
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p id={ayudaId} className="text-xs text-tinta-suave">Mínimo 12 caracteres. El barbero puede cambiarla en Mi cuenta.</p>
          <Boton pequeno variante="fantasma" aria-pressed={mostrar} onClick={() => setMostrar(!mostrar)}>Mostrar contraseña</Boton>
        </div>
      </div>
      {guardar.error && <p role="alert" className="text-sm text-peligro">{guardar.error.message}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Boton variante="secundario" onClick={alCerrar} disabled={guardar.isPending}>{textoCancelar}</Boton>
        <Boton type="submit" cargando={guardar.isPending}>{correoActual ? "Guardar contraseña" : "Crear acceso"}</Boton>
      </div>
    </form>
  );
}
