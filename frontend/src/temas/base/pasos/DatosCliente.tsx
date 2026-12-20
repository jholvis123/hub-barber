import { useState, type FormEvent } from "react";
import { useCrearReserva } from "../../../core/reserva/hooks/use-crear-reserva";
import { useFlujoReserva } from "../../../core/reserva/hooks/use-flujo-reserva";
import { useTarjetaSellos } from "../../../core/reserva/hooks/use-tarjeta-sellos";
import { fechaLarga, hora12 } from "../../../core/utilidades/fechas";
import { errorTelefono, formatearTelefono } from "../../../core/utilidades/telefono";
import { AvisoError } from "../../../ui/componentes/AvisoError";
import { Boton } from "../../../ui/componentes/Boton";
import { IconoFlecha, IconoWhatsapp } from "../../../ui/iconos";
import { BarraAccion } from "../componentes/BarraAccion";
import { TarjetaSellos } from "../componentes/TarjetaSellos";
import { Titulo } from "../componentes/Titulo";

export function DatosCliente() {
  const { barbero, servicio, fecha, horario, cliente, invitacion, actualizarCliente, retroceder } = useFlujoReserva();
  const crear = useCrearReserva();
  const tarjeta = useTarjetaSellos();
  const [tocado, setTocado] = useState(false);

  // Con enlace del bot, el teléfono ya viene verificado por WhatsApp.
  const verificado = invitacion?.estado === "valida";
  const errorTel = verificado ? null : errorTelefono(cliente.telefono);
  const errorNombre = cliente.nombre.trim().length < 2 ? "Escribe tu nombre" : null;
  const valido = !errorTel && !errorNombre;
  const horarioOcupado = crear.error && "codigo" in crear.error && crear.error.codigo === "CONFLICTO";

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setTocado(true);
    if (valido) crear.mutate();
  };

  return (
    <form onSubmit={enviar} className="flex flex-1 flex-col">
      <Titulo texto="Tus datos" subtitulo={verificado ? "Te confirmamos por WhatsApp" : "Para avisarte de tu cita"} />

      {barbero && servicio && fecha && horario && (
        <div className="mx-5 mb-6 rounded-tema border border-borde bg-superficie p-4">
          <p className="text-sm text-suave first-letter:uppercase">{fechaLarga(fecha)}</p>
          <p className="titulo mt-1 text-3xl text-texto">{hora12(horario.hora)}</p>
          <p className="mt-2 text-sm text-texto">
            {servicio.nombre} con {barbero.nombre} · <span className="font-semibold">{servicio.precioTexto}</span>
          </p>
        </div>
      )}

      <div className="flex flex-col gap-4 px-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-texto">Nombre</span>
          <input
            value={cliente.nombre}
            onChange={(e) => actualizarCliente({ nombre: e.target.value })}
            autoComplete="given-name"
            placeholder="¿Cómo te llamas?"
            className="h-13 rounded-tema border border-borde bg-superficie px-4 text-texto outline-none placeholder:text-suave focus:border-acento"
          />
          {tocado && errorNombre && <span className="text-xs text-red-500">{errorNombre}</span>}
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="flex items-center gap-1.5 text-sm font-medium text-texto">
            <IconoWhatsapp width={16} height={16} /> WhatsApp
          </span>
          {verificado ? (
            <div className="flex h-13 items-center justify-between rounded-tema border border-borde bg-superficie-alt px-4">
              <span className="text-texto">{formatearTelefono(cliente.telefono)}</span>
              <span className="text-xs font-semibold text-acento">✓ Verificado</span>
            </div>
          ) : (
            <div className="flex h-13 items-center rounded-tema border border-borde bg-superficie focus-within:border-acento">
              <span className="pl-4 pr-2 text-suave">+591</span>
              <input
                value={cliente.telefono}
                onChange={(e) => actualizarCliente({ telefono: e.target.value })}
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="7123 4567"
                className="h-full min-w-0 flex-1 bg-transparent pr-4 text-texto outline-none placeholder:text-suave"
              />
            </div>
          )}
          {tocado && errorTel && <span className="text-xs text-red-500">{errorTel}</span>}
          {invitacion?.estado === "vencida" && (
            <span className="text-xs text-suave">Tu enlace de WhatsApp venció. Escribe tu número para reservar igual.</span>
          )}
        </label>

        {verificado && tarjeta && <TarjetaSellos tarjeta={tarjeta} />}

        <AvisoError mensaje={crear.error?.message ?? null} />
        {horarioOcupado && (
          <Boton variante="secundario" onClick={retroceder}>
            Elegir otra hora
          </Boton>
        )}
      </div>

      <BarraAccion>
        <Boton tipo="submit" cargando={crear.isPending} deshabilitado={tocado && !valido}>
          Confirmar reserva <IconoFlecha />
        </Boton>
      </BarraAccion>
    </form>
  );
}
