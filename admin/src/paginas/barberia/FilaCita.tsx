import type { AccionCita, CitaAgenda } from "@bar/shared";
import { useState } from "react";
import { useCambiarEstadoCita } from "../../core/consultas/agenda";
import { accionesPosibles, enlaceWhatsapp, ESTADOS_CITA, TEXTO_ACCION } from "../../core/utilidades/citas";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Insignia } from "../../ui/componentes/Insignia";
import { HojaCerrarCita } from "../caja/HojaCerrarCita";
import { HojaDevolucion } from "../caja/HojaDevolucion";

/** Una cita con sus acciones; en móvil se apila. */
/** El adelanto con QR, tal como se ve en la fila de la agenda. */
const ADELANTO: Record<string, { tono: "exito" | "alerta" | "neutro"; texto: string }> = {
  esperando: { tono: "neutro", texto: "Esperando adelanto" },
  en_revision: { tono: "alerta", texto: "Verificar adelanto" },
  aprobado: { tono: "exito", texto: "Adelantó" },
};

export function FilaCita({ barberiaId, cita: c, zona, moneda = "BOB" }: { barberiaId: string; cita: CitaAgenda; zona: string; moneda?: string }) {
  const cambiar = useCambiarEstadoCita(barberiaId);
  const [cerrando, setCerrando] = useState(false);
  const [devolviendo, setDevolviendo] = useState(false);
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
  // Atendida sin cobrar (la marcó otro o se cobró aparte): se cobra desde aquí.
  const porCobrar = c.estado === "COMPLETADA" && !c.cobro;
  const insigniaAdelanto = c.adelanto ? ADELANTO[c.adelanto.estado] : undefined;

  return (
    <li className={`flex gap-3 border-b border-linea px-4 py-3 last:border-0 sm:gap-4 sm:px-5 ${apagada ? "bg-papel/60 text-tinta-tenue" : ""}`}>
      <span className="w-14 shrink-0 text-sm font-semibold tabular-nums sm:w-24">
        {hora(c.inicio)}
        <span className="block text-xs font-normal text-tinta-tenue">a {hora(c.fin)}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
        <div className="min-w-0 sm:min-w-40 sm:flex-1">
          <p className={`flex items-center gap-2 font-semibold ${apagada ? "line-through" : ""}`}>
            <span className="truncate">{nombre}</span>
            {c.llegada && !apagada && (
              <Insignia tono={c.llegada === "llego" ? "exito" : "acento"}>
                {c.llegada === "llego" ? "Ya llegó" : "En camino"}
                {c.llegadaEn && ` · ${hora(c.llegadaEn)}`}
              </Insignia>
            )}
            {insigniaAdelanto && !apagada && (
              <Insignia tono={insigniaAdelanto.tono}>{insigniaAdelanto.texto} {c.adelanto?.montoTexto}</Insignia>
            )}
          </p>
          <a href={enlaceWhatsapp(c.cliente.telefono)} target="_blank" rel="noreferrer" className="text-xs text-tinta-tenue hover:text-acento">
            {c.cliente.telefono} · WhatsApp ↗
          </a>
        </div>
        <div className="text-sm sm:min-w-36 sm:flex-1">
          {c.servicio.nombre}
          <span className="block text-xs text-tinta-tenue">con {c.barbero.nombre}</span>
        </div>
        <div className="flex items-center gap-3 sm:contents">
          <span className="text-sm tabular-nums sm:w-20 sm:text-right">{c.precioTexto}</span>
          <span className="sm:w-28">
            <Insignia tono={estado.tono}>{estado.texto}</Insignia>
          </span>
        </div>
        {c.cobro && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:w-full">
            <p className="text-xs text-tinta-suave">
              Cobrado {c.cobro.cobradoTexto} · {c.cobro.metodo === "QR" ? "QR" : "efectivo"}
              {c.cobro.atendio.id !== c.barbero.id && ` · atendió ${c.cobro.atendio.nombre}`}
              {c.cobro.devueltoTexto && <span className="text-peligro"> · devuelto {c.cobro.devueltoTexto}</span>}
            </p>
            {c.cobro.devueltoCentavos < c.cobro.cobradoCentavos && (
              <button type="button" onClick={() => setDevolviendo(true)} className="text-xs font-semibold text-tinta-tenue underline-offset-2 hover:text-peligro hover:underline">
                Devolver
              </button>
            )}
          </div>
        )}
        {porCobrar && (
          <div className="sm:w-44 sm:text-right">
            <Boton pequeno onClick={() => setCerrando(true)}>Cobrar</Boton>
          </div>
        )}
        {acciones.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:w-44 sm:justify-end">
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
              ) : accion === "completar" ? (
                <Boton key={accion} pequeno onClick={() => setCerrando(true)} disabled={cambiar.isPending}>
                  Cerrar cita
                </Boton>
              ) : (
                <Boton
                  key={accion}
                  pequeno
                  variante={accion === "no-asistio" ? "peligro" : "secundario"}
                  onClick={() => void ejecutar(accion)}
                  cargando={cambiar.isPending && cambiar.variables?.accion === accion}
                  disabled={cambiar.isPending}
                >
                  {TEXTO_ACCION[accion]}
                </Boton>
              ),
            )}
          </div>
        )}
      </div>
      {devolviendo && c.cobro && (
        <HojaDevolucion
          barberiaId={barberiaId}
          moneda={moneda}
          alCerrar={() => setDevolviendo(false)}
          cita={{ reservaId: c.id, cliente: nombre, servicio: c.servicio.nombre, cobro: c.cobro }}
        />
      )}

      {cerrando && (
        <HojaCerrarCita
          barberiaId={barberiaId}
          moneda={moneda}
          alCerrar={() => setCerrando(false)}
          cita={{ reservaId: c.id, cliente: nombre, servicio: c.servicio.nombre, hora: hora(c.inicio), precioCentavos: c.precioCentavos, barbero: c.barbero, adelantoCentavos: c.adelanto?.estado === "aprobado" ? c.adelanto.montoCentavos : 0 }}
        />
      )}
    </li>
  );
}
