import { useEffect, useState } from "react";
import { Link } from "react-router";
import { mapasDisponibles } from "../../../paginas/como-llegar/google-maps";
import { enlaceChat } from "../../../core/utilidades/whatsapp";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { fechaLarga, hora12 } from "../../../core/utilidades/fechas";
import { CheckDibujado } from "../../../motion/efectos/CheckDibujado";
import { Revelar } from "../../../motion/efectos/Revelar";
import { Avatar } from "../../../ui/componentes/Avatar";
import { IconoFlecha, IconoUbicacion, IconoWhatsapp } from "../../../ui/iconos";

export function Confirmado() {
  const { reserva, barberia, invitacion } = useFlujoReserva();
  const chat = barberia.whatsappNumero ? enlaceChat(barberia.whatsappNumero) : null;
  const vinoDelBot = invitacion?.estado === "valida";
  // Quien llegó desde el bot vuelve solo al chat, donde ya le espera la confirmación.
  const [segundos, setSegundos] = useState<number | null>(chat && vinoDelBot ? 6 : null);
  useEffect(() => {
    if (segundos === null || !chat) return;
    if (segundos <= 0) {
      window.location.href = chat;
      return;
    }
    const t = setTimeout(() => setSegundos(segundos - 1), 1000);
    return () => clearTimeout(t);
  }, [segundos, chat]);
  if (!reserva) return null;
  const nombre = reserva.cliente.nombre;
  const pideAdelanto = !!reserva.adelanto && reserva.adelanto.estado !== "aprobado";
  const plazo = reserva.adelanto
    ? new Date(reserva.adelanto.venceEn).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: barberia.zonaHoraria })
    : null;

  return (
    <div className="flex flex-1 flex-col items-center px-5 pt-10 pb-10 text-center">
      <div className="text-acento">
        <CheckDibujado tamano={88} />
      </div>
      <Revelar retraso={0.7}>
        <h1 className="titulo mt-6 text-4xl text-texto">{nombre ? `¡Listo, ${nombre}!` : "¡Listo!"}</h1>
        <p className="mt-2 text-suave">{pideAdelanto ? "Tu hora quedó apartada" : "Tu hora quedó agendada"}</p>
      </Revelar>

      {pideAdelanto && reserva.adelanto && (
        <Revelar retraso={0.8} className="mt-6 w-full">
          <div className="rounded-tema border border-acento/40 bg-acento/10 p-4 text-left text-sm text-texto">
            <p className="font-semibold">Falta un paso: adelanta {reserva.adelanto.montoTexto}</p>
            <p className="mt-1 text-suave">
              Te enviamos el QR por WhatsApp. Paga y mándanos la foto del comprobante ahí mismo
              {plazo ? ` antes de las ${plazo}` : ""}; cuando la barbería lo verifique, tu cita queda confirmada.
            </p>
          </div>
        </Revelar>
      )}

      <Revelar retraso={0.9} className="mt-8 w-full">
        <div className="flex items-center gap-4 rounded-tema border border-borde bg-superficie p-4 text-left">
          <Avatar nombre={reserva.barbero.nombre} fotoUrl={reserva.barbero.fotoUrl} className="size-16 rounded-tema text-3xl" />
          <div className="min-w-0">
            <p className="titulo text-3xl text-texto">{hora12(reserva.hora)}</p>
            <p className="text-sm text-suave first-letter:uppercase">{fechaLarga(reserva.fecha)}</p>
            <p className="mt-1 truncate text-sm text-texto">
              {reserva.servicio.nombre} con {reserva.barbero.nombre} · {reserva.precioTexto}
            </p>
          </div>
        </div>
        {barberia.ubicacion && mapasDisponibles ? (
          <Link
            to={`/${barberia.slug}/como-llegar`}
            className="mt-4 flex items-center gap-3 rounded-tema border border-borde bg-superficie p-3 text-left"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-tema bg-acento text-sobre-acento">
              <IconoUbicacion width={20} height={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-texto">Cómo llegar</span>
              <span className="block truncate text-sm text-suave">{barberia.direccion ?? "Te guiamos hasta la puerta"}</span>
            </span>
            <IconoFlecha width={18} height={18} className="shrink-0 text-suave" />
          </Link>
        ) : (
          barberia.direccion && (
            <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-suave">
              <IconoUbicacion width={16} height={16} /> {barberia.direccion}
            </p>
          )
        )}
      </Revelar>

      {/* Solo se promete WhatsApp a quien llegó por el bot: a los demás el sistema no les escribe. */}
      {(vinoDelBot || chat) && (
        <Revelar retraso={1.1} className="mt-auto flex w-full flex-col items-center gap-3 pt-10">
          {vinoDelBot && (
            <p className="flex items-center justify-center gap-2 text-sm text-suave">
              <IconoWhatsapp width={18} height={18} /> Te enviamos la confirmación por WhatsApp
            </p>
          )}
          {chat && (
            <a href={chat} className="flex w-full items-center justify-center gap-2 rounded-tema bg-acento px-5 py-4 font-semibold text-sobre-acento">
              <IconoWhatsapp width={20} height={20} /> {vinoDelBot ? "Volver a WhatsApp" : "Escríbenos por WhatsApp"}
            </a>
          )}
          {segundos !== null && segundos > 0 && (
            <button type="button" onClick={() => setSegundos(null)} className="text-xs text-suave underline">
              Te llevamos al chat en {segundos} s · Quedarme aquí
            </button>
          )}
        </Revelar>
      )}
    </div>
  );
}
