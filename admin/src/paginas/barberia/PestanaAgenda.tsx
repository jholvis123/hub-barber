import type { AccionCita, CitaAgenda } from "@bar/shared";
import { useSearchParams } from "react-router";
import { useAgenda, useCambiarEstadoCita } from "../../core/consultas/agenda";
import { useBarberos } from "../../core/consultas/barberos";
import { accionesPosibles, enlaceWhatsapp, ESTADOS_CITA, sumarDias, TEXTO_ACCION } from "../../core/utilidades/citas";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { useBarberiaActual } from "./MarcoBarberia";

/** Agenda de un día en la hora de la barbería. Fecha y barbero van en la URL (?fecha=&barbero=). */
export function PestanaAgenda() {
  const b = useBarberiaActual();
  const zona = b.zonaHoraria;
  const hoy = instanteALocal(new Date().toISOString(), zona).slice(0, 10);
  const [params, setParams] = useSearchParams();
  const fecha = params.get("fecha") ?? hoy;
  const barberoId = params.get("barbero") ?? undefined;
  const cambiar = (clave: string, valor: string | undefined) =>
    setParams((p) => {
      const nuevo = new URLSearchParams(p);
      if (valor) nuevo.set(clave, valor);
      else nuevo.delete(clave);
      return nuevo;
    });

  const filtro = { desde: localAInstante(`${fecha}T00:00`, zona), hasta: localAInstante(`${sumarDias(fecha, 1)}T00:00`, zona), barberoId };
  const agenda = useAgenda(b.id, filtro);
  const barberos = useBarberos(b.id);
  const titulo = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${fecha}T12:00:00Z`));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Boton variante="secundario" pequeno onClick={() => cambiar("fecha", sumarDias(fecha, -1))} aria-label="Día anterior">
          ←
        </Boton>
        <Boton variante="secundario" pequeno onClick={() => cambiar("fecha", sumarDias(fecha, 1))} aria-label="Día siguiente">
          →
        </Boton>
        <h2 className="mx-2 text-lg font-semibold first-letter:uppercase">{titulo}</h2>
        {fecha !== hoy && (
          <Boton variante="fantasma" pequeno onClick={() => cambiar("fecha", undefined)}>
            Hoy
          </Boton>
        )}
        <div className="ml-auto flex gap-2">
          <input
            type="date"
            aria-label="Elegir fecha"
            value={fecha}
            onChange={(e) => e.target.value && cambiar("fecha", e.target.value)}
            className="h-8 rounded-lg border border-linea bg-tarjeta px-2 text-sm"
          />
          <select
            aria-label="Filtrar por barbero"
            value={barberoId ?? ""}
            onChange={(e) => cambiar("barbero", e.target.value || undefined)}
            className="h-8 rounded-lg border border-linea bg-tarjeta px-2 text-sm"
          >
            <option value="">Todos los barberos</option>
            {barberos.data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {agenda.isPending ? (
        <Cargando />
      ) : agenda.error ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Dato titulo="Por atender" valor={agenda.data.resumen.vigentes} />
            <Dato titulo="Atendidas" valor={agenda.data.resumen.completadas} />
            <Dato titulo="No vinieron" valor={agenda.data.resumen.noAsistio} />
            <Dato titulo="Canceladas" valor={agenda.data.resumen.canceladas} />
            <Dato titulo="Ingreso estimado" valor={agenda.data.resumen.ingresoEstimadoTexto} />
          </div>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Sin citas este día" />
          ) : (
            <ul className={`overflow-hidden rounded-xl border border-linea bg-tarjeta transition-opacity ${agenda.isPlaceholderData ? "opacity-60" : ""}`}>
              {agenda.data.citas.map((c) => (
                <FilaCita key={c.id} barberiaId={b.id} cita={c} zona={zona} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string | number }) {
  return (
    <div className="rounded-xl border border-linea bg-tarjeta px-4 py-3">
      <p className="text-xs text-tinta-tenue">{titulo}</p>
      <p className="text-xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

function FilaCita({ barberiaId, cita: c, zona }: { barberiaId: string; cita: CitaAgenda; zona: string }) {
  const cambiar = useCambiarEstadoCita(barberiaId);
  const hora = (iso: string) => instanteALocal(iso, zona).slice(11);
  const estado = ESTADOS_CITA[c.estado];
  const acciones = accionesPosibles(c, new Date());
  const nombre = c.cliente.nombre ?? "Cliente sin nombre";
  const ejecutar = (accion: AccionCita) =>
    cambiar.mutateAsync({ reservaId: c.id, accion }).then(
      () => avisar(`${nombre}: ${TEXTO_ACCION[accion].toLowerCase()}`),
      avisarError,
    );
  const apagada = c.estado === "CANCELADA";

  return (
    <li className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-linea px-5 py-3 last:border-0 ${apagada ? "bg-papel/60 text-tinta-tenue" : ""}`}>
      <span className="w-24 text-sm font-semibold tabular-nums">
        {hora(c.inicio)}
        <span className="block text-xs font-normal text-tinta-tenue">a {hora(c.fin)}</span>
      </span>
      <div className="min-w-40 flex-1">
        <p className={`font-semibold ${apagada ? "line-through" : ""}`}>{nombre}</p>
        <a href={enlaceWhatsapp(c.cliente.telefono)} target="_blank" rel="noreferrer" className="text-xs text-tinta-tenue hover:text-acento">
          {c.cliente.telefono} · WhatsApp ↗
        </a>
      </div>
      <div className="min-w-36 flex-1 text-sm">
        {c.servicio.nombre}
        <span className="block text-xs text-tinta-tenue">con {c.barbero.nombre}</span>
      </div>
      <span className="w-20 text-right text-sm tabular-nums">{c.precioTexto}</span>
      <span className="w-28">
        <Insignia tono={estado.tono}>{estado.texto}</Insignia>
      </span>
      <div className="flex w-44 justify-end gap-1.5">
        {acciones.map((accion) =>
          accion === "cancelar" ? (
            <ConfirmarAccion
              key={accion}
              titulo="Cancelar cita"
              mensaje={
                <>
                  Se liberará el horario de {c.barbero.nombre} a las {hora(c.inicio)}.{" "}
                  Le avisaremos por WhatsApp con un enlace para elegir otra hora. <span className="text-tinta-tenue">Si no escribió a la barbería en las últimas 24 h, WhatsApp no deja enviarle el aviso: escríbele tú.</span>
                </>
              }
              textoConfirmar="Cancelar cita"
              peligro
              alConfirmar={() => ejecutar("cancelar")}
            >
              {(abrir) => (
                <Boton pequeno variante="fantasma" onClick={abrir} disabled={cambiar.isPending}>
                  Cancelar
                </Boton>
              )}
            </ConfirmarAccion>
          ) : (
            <Boton
              key={accion}
              pequeno
              variante={accion === "no-asistio" ? "peligro" : accion === "completar" ? "primario" : "secundario"}
              onClick={() => void ejecutar(accion)}
              cargando={cambiar.isPending && cambiar.variables?.accion === accion}
              disabled={cambiar.isPending}
            >
              {TEXTO_ACCION[accion]}
            </Boton>
          ),
        )}
      </div>
    </li>
  );
}
