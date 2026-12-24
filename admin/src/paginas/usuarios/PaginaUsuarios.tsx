import type { RolEquipo } from "@bar/shared";
import { useState } from "react";
import { useBarberias } from "../../core/consultas/barberias";
import { useCambiarActivoUsuario, useEliminarUsuario, useUsuarios } from "../../core/consultas/usuarios";
import { fechaCorta } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { BotonEliminar } from "../../ui/componentes/BotonEliminar";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { DialogoNuevoUsuario } from "./DialogoNuevoUsuario";
import { NOMBRE_ROL } from "./roles";

const ZONA = "America/La_Paz";
const FILTROS_ROL: { id: RolEquipo | ""; texto: string }[] = [
  { id: "", texto: "Todos" },
  { id: "DUENO", texto: "Dueños" },
  { id: "CAJERO", texto: "Cajeros" },
  { id: "BARBERO", texto: "Barberos" },
];

/** Superadmin: las cuentas de todas las barberías, con quién puede entrar y quién no. */
export function PaginaUsuarios() {
  const barberias = useBarberias();
  const [barberiaId, setBarberiaId] = useState("");
  const [rol, setRol] = useState<RolEquipo | "">("");
  const usuarios = useUsuarios({ barberiaId: barberiaId || undefined, rol: rol || undefined });
  const cambiarActivo = useCambiarActivoUsuario();
  const eliminar = useEliminarUsuario();
  const [creando, setCreando] = useState(false);

  return (
    <>
      <Encabezado
        titulo="Usuarios y accesos"
        subtitulo="Dueños, cajeros y barberos que entran al panel de cada barbería."
        acciones={<Boton onClick={() => setCreando(true)} disabled={!barberias.data?.length}>Nuevo usuario</Boton>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          aria-label="Filtrar por barbería"
          value={barberiaId}
          onChange={(e) => setBarberiaId(e.target.value)}
          className="min-h-11 rounded-lg border border-linea bg-tarjeta px-3 text-sm text-tinta"
        >
          <option value="">Todas las barberías</option>
          {barberias.data?.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
        </select>
        <div role="group" aria-label="Filtrar por rol" className="flex flex-wrap gap-1.5">
          {FILTROS_ROL.map((f) => (
            <button
              key={f.texto}
              type="button"
              aria-pressed={rol === f.id}
              onClick={() => setRol(f.id)}
              className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${
                rol === f.id ? "border-acento bg-acento text-sobre-acento" : "border-linea bg-tarjeta text-tinta-suave hover:text-tinta"
              }`}
            >
              {f.texto}
            </button>
          ))}
        </div>
      </div>

      {usuarios.isPending ? (
        <Cargando />
      ) : usuarios.error ? (
        <ErrorCarga error={usuarios.error} alReintentar={() => void usuarios.refetch()} />
      ) : usuarios.data.length === 0 ? (
        <Vacio titulo="Nadie con ese filtro">Crea un usuario o cambia el filtro.</Vacio>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
          {usuarios.data.map((u) => (
            <li key={u.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-linea px-4 py-3 last:border-0 sm:px-5 ${u.activo ? "" : "bg-papel"}`}>
              <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-acento-suave text-sm font-bold text-acento-oscuro">
                  {u.nombre.split(" ").map((p) => p.charAt(0)).slice(0, 2).join("").toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${u.activo ? "" : "text-tinta-suave"}`}>{u.nombre}</p>
                  <p className="truncate text-xs text-tinta-tenue">{u.correo}</p>
                </div>
              </div>
              <div className="flex min-w-0 flex-[1_1_12rem] items-center gap-2">
                <Insignia tono={u.rol === "DUENO" ? "acento" : "neutro"}>{NOMBRE_ROL[u.rol]}</Insignia>
                <span className="truncate text-sm text-tinta-suave">{u.barberia?.nombre ?? "—"}</span>
              </div>
              <p className="flex-[1_1_9rem] text-xs text-tinta-tenue">
                {u.ultimoIngresoEn ? `Entró ${fechaCorta(u.ultimoIngresoEn, ZONA)}` : "Nunca entró"}
              </p>
              <Interruptor
                activo={u.activo}
                deshabilitado={cambiarActivo.isPending}
                etiqueta={u.activo ? "Con acceso" : "Sin acceso"}
                alCambiar={(activo) =>
                  cambiarActivo.mutate(
                    { id: u.id, activo },
                    { onSuccess: () => avisar(activo ? `${u.nombre} puede entrar otra vez.` : `${u.nombre} ya no puede entrar al panel.`), onError: avisarError },
                  )
                }
              />
              <ConfirmarAccion titulo={`Eliminar la cuenta de ${u.nombre}`} textoConfirmar="Eliminar cuenta" peligro
                mensaje={`${u.correo} ya no podrá entrar al panel y se cierran sus sesiones.${u.rol === "BARBERO" ? " Su ficha de barbero no se toca." : ""} Lo que hizo queda en la actividad.`}
                alConfirmar={() => eliminar.mutateAsync(u.id).then(() => avisar(`Cuenta de ${u.nombre} eliminada.`), avisarError)}>
                {(abrir) => <BotonEliminar etiqueta={`Eliminar la cuenta de ${u.nombre}`} onClick={abrir} disabled={eliminar.isPending} />}
              </ConfirmarAccion>
            </li>
          ))}
        </ul>
      )}

      {barberias.data && (
        <DialogoNuevoUsuario
          abierto={creando}
          alCerrar={() => setCreando(false)}
          barberias={barberias.data}
          barberiaInicial={barberiaId || barberias.data[0]?.id || ""}
        />
      )}
    </>
  );
}
