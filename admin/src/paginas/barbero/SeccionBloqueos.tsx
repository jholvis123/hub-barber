import { useState, type FormEvent } from "react";
import { useBloqueos, useBloqueosMutaciones } from "../../core/consultas/barberos";
import { fechaCorta, instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

/** Vacaciones, trámites o días libres: en ese tiempo no se puede reservar con este barbero. */
export function SeccionBloqueos({ barberiaId, barberoId, zona }: { barberiaId: string; barberoId: string; zona: string }) {
  const bloqueos = useBloqueos(barberiaId, barberoId);
  const { crear, eliminar } = useBloqueosMutaciones(barberiaId, barberoId);
  const manana = instanteALocal(new Date(Date.now() + 86_400_000).toISOString(), zona).slice(0, 10);
  const [inicio, setInicio] = useState(`${manana}T09:00`);
  const [fin, setFin] = useState(`${manana}T21:00`);
  const [motivo, setMotivo] = useState("");

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    crear.mutate(
      { inicio: localAInstante(inicio, zona), fin: localAInstante(fin, zona), motivo: motivo.trim() || null },
      {
        onSuccess: (b) => {
          setMotivo("");
          if (b.reservasAfectadas > 0)
            avisar(`Bloqueo creado. Ojo: ${b.reservasAfectadas} cita(s) ya agendada(s) caen en ese tiempo; avisa a esos clientes.`, "info");
          else avisar("Bloqueo creado");
        },
        onError: avisarError,
      },
    );
  };

  return (
    <Tarjeta titulo="Días libres y bloqueos" descripcion="En estos periodos no se podrá reservar con este barbero. Horas en la zona de la barbería.">
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        <Campo etiqueta="Desde" type="datetime-local" step={300} required value={inicio} onChange={(e) => setInicio(e.target.value)} />
        <Campo etiqueta="Hasta" type="datetime-local" step={300} required value={fin} min={inicio} onChange={(e) => setFin(e.target.value)} />
        <div className="sm:col-span-2">
          <Campo etiqueta="Motivo" maxLength={120} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Opcional: vacaciones, trámite…" />
        </div>
        <Boton type="submit" cargando={crear.isPending} className="min-h-11 w-full px-5 sm:col-span-2 sm:w-auto sm:justify-self-end">
          Bloquear
        </Boton>
      </form>

      <div className="mt-5">
        {bloqueos.isPending ? (
          <Cargando />
        ) : bloqueos.error ? (
          <ErrorCarga error={bloqueos.error} />
        ) : bloqueos.data.length === 0 ? (
          <p className="text-sm text-tinta-tenue">No hay bloqueos próximos.</p>
        ) : (
          <ul className="divide-y divide-linea rounded-lg border border-linea">
            {bloqueos.data.map((b) => (
              <li key={b.id} className="flex items-center gap-4 px-4 py-2.5 text-sm">
                <span className="tabular-nums">
                  {fechaCorta(b.inicio, zona)} → {fechaCorta(b.fin, zona)}
                </span>
                <span className="flex-1 truncate text-tinta-tenue">{b.motivo}</span>
                <Boton
                  pequeno
                  variante="fantasma"
                  disabled={eliminar.isPending && eliminar.variables === b.id}
                  onClick={() => eliminar.mutate(b.id, { onSuccess: () => avisar("Bloqueo eliminado"), onError: avisarError })}
                >
                  Eliminar
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tarjeta>
  );
}
