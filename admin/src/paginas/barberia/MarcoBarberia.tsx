import type { BarberiaAdmin } from "@bar/shared";
import { Suspense, useState } from "react";
import { Outlet, useOutletContext, useParams } from "react-router";
import { useActualizarBarberia, useBarberia } from "../../core/consultas/barberias";
import { useSesion } from "../../core/consultas/use-sesion";
import { DialogoCitaRapida } from "./DialogoCitaRapida";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Pestanas } from "../../ui/componentes/Pestanas";

/** Las pestañas reciben la barbería ya cargada. */
export const useBarberiaActual = () => useOutletContext<BarberiaAdmin>();

export function MarcoBarberia() {
  const { barberiaId = "" } = useParams();
  const { data: b, isPending, error, refetch } = useBarberia(barberiaId);
  const actualizar = useActualizarBarberia(barberiaId);
  const rol = useSesion().data?.rol;
  const [registrando, setRegistrando] = useState(false);

  if (isPending) return <Cargando />;
  if (error) return <ErrorCarga error={error} alReintentar={() => void refetch()} />;

  const lista = b.totales.barberosActivos > 0 && b.totales.serviciosActivos > 0;
  const cambiarEstado = (activa: boolean) =>
    actualizar.mutateAsync({ activa }).then(
      () => avisar(activa ? "Barbería activada: ya recibe reservas." : "Barbería desactivada."),
      avisarError,
    );

  return (
    <>
      <Encabezado
        volver={{ a: "/", texto: "Barberías" }}
        titulo={
          <span className="flex flex-wrap items-center gap-3">
            {b.nombre} {b.activa ? <Insignia tono="exito">Activa</Insignia> : <Insignia tono="alerta">Inactiva</Insignia>}
          </span>
        }
        subtitulo={
          <a href={b.urlReserva} target="_blank" rel="noreferrer" className="break-all text-sm underline-offset-4 hover:underline">
            {b.urlReserva} ↗
          </a>
        }
        acciones={
          <>
            {(rol === "SUPERADMIN" || rol === "DUENO") && <Boton onClick={() => setRegistrando(true)}>Registro rápido</Boton>}
            <Boton variante="secundario" onClick={() => void navigator.clipboard.writeText(b.urlReserva).then(() => avisar("Enlace copiado"))}>
              Copiar enlace
            </Boton>
            {b.activa ? (
              <ConfirmarAccion
                titulo="Desactivar barbería"
                mensaje={
                  <>
                    La web de reservas dejará de mostrarse y nadie podrá reservar. Las {b.totales.reservasProximas} citas ya
                    agendadas se mantienen.
                  </>
                }
                textoConfirmar="Desactivar"
                peligro
                alConfirmar={() => cambiarEstado(false)}
              >
                {(abrir) => (
                  <Boton variante="peligro" onClick={abrir}>
                    Desactivar
                  </Boton>
                )}
              </ConfirmarAccion>
            ) : (
              <Boton
                onClick={() => void cambiarEstado(true)}
                disabled={!lista}
                cargando={actualizar.isPending}
                title={lista ? undefined : "Necesita al menos un barbero y un servicio activos"}
              >
                Activar
              </Boton>
            )}
          </>
        }
      />

      {!b.activa && <ListaPendientes barberia={b} />}

      <Pestanas
        pestanas={[
          { a: `/barberias/${b.id}/agenda`, texto: "Agenda" },
          { a: `/barberias/${b.id}/clientes`, texto: "Clientes" },
          { a: `/barberias/${b.id}`, texto: "Datos", fin: true },
          { a: `/barberias/${b.id}/servicios`, texto: `Servicios (${b.totales.serviciosActivos})` },
          { a: `/barberias/${b.id}/barberos`, texto: `Barberos (${b.totales.barberosActivos})` },
          { a: `/barberias/${b.id}/reglas`, texto: "Reglas" },
          { a: `/barberias/${b.id}/actividad`, texto: "Actividad" },
        ]}
      />
      <div className="pt-6">
        <Suspense fallback={<Cargando texto="Cargando sección…" />}>
          <Outlet context={b} />
        </Suspense>
      </div>
      <DialogoCitaRapida barberiaId={b.id} abierto={registrando} alCerrar={() => setRegistrando(false)} />
    </>
  );
}

/** Qué falta para poder activar. */
function ListaPendientes({ barberia: b }: { barberia: BarberiaAdmin }) {
  const pasos = [
    { hecho: true, texto: "Crear la barbería" },
    { hecho: b.totales.serviciosActivos > 0, texto: "Agregar al menos un servicio" },
    { hecho: b.totales.barberosActivos > 0, texto: "Agregar al menos un barbero (con horario para que aparezca)" },
    { hecho: false, texto: "Activarla" },
  ];
  return (
    <div className="mb-6 rounded-xl border border-alerta/30 bg-alerta-suave/60 px-5 py-4">
      <p className="mb-2 text-sm font-semibold text-alerta">Esta barbería aún no recibe reservas</p>
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {pasos.map((p, i) => (
          <li key={p.texto} className={p.hecho ? "text-tinta-tenue line-through" : "text-tinta"}>
            {p.hecho ? "✓" : `${i + 1}.`} {p.texto}
          </li>
        ))}
      </ol>
    </div>
  );
}
