import type { MetodoCobro, QuienDescuenta } from "@bar/shared";
import { useState } from "react";
import { useBarberos } from "../../core/consultas/barberos";
import { useCerrarCita } from "../../core/consultas/caja";
import { useReglas } from "../../core/consultas/reglas";
import { useTarjetaDeReserva } from "../../core/consultas/sellos";
import { useSesion } from "../../core/consultas/use-sesion";
import { entradaACentavos, formatearDinero } from "../../core/utilidades/dinero";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Opciones } from "../../ui/componentes/Opciones";
import { FilaSellos } from "../clientes/TarjetaSellosCliente";

/** Lo mínimo de una cita para cerrarla (sirve para la agenda y para "Por cobrar"). */
export interface CitaACerrar {
  reservaId: string;
  cliente: string;
  servicio: string;
  hora: string;
  precioCentavos: number;
  barbero: { id: string; nombre: string };
  /** Adelanto verificado que el cliente ya pagó por QR. */
  adelantoCentavos?: number;
}

interface Props {
  barberiaId: string;
  moneda: string;
  /** Se monta solo mientras se cierra esta cita. */
  cita: CitaACerrar;
  alCerrar: () => void;
}

type Descuento = 0 | 10 | 20 | 50 | "otro";

/** Cerrar una cita en un paso: quién atendió, descuento y cómo pagó. */
export function HojaCerrarCita({ barberiaId, moneda, cita, alCerrar }: Props) {
  const cerrar = useCerrarCita(barberiaId);
  const barberos = useBarberos(barberiaId);
  const reglas = useReglas(barberiaId);
  const { data: sesion } = useSesion();
  const [barberoId, setBarberoId] = useState(cita.barbero.id);
  const [descuento, setDescuento] = useState<Descuento>(0);
  const [otroMonto, setOtroMonto] = useState("");
  const [descuentoPor, setDescuentoPor] = useState<QuienDescuenta>("dueno");
  const [metodo, setMetodo] = useState<MetodoCobro>("EFECTIVO");
  const tarjeta = useTarjetaDeReserva(barberiaId, cita.reservaId).data?.tarjeta ?? null;
  const [usarPremio, setUsarPremio] = useState(false);
  const premio = usarPremio && tarjeta?.premioListo === true;

  const rol = sesion?.rol;
  // Mientras cargan las reglas se muestra; el servidor rechaza si no tiene permiso.
  const puedeDescontar = !rol || rol === "SUPERADMIN" || reglas.data?.permisos.aplicarDescuento[rol] !== false;
  const dinero = (c: number) => formatearDinero(c, moneda);

  const descuentoCentavos = premio
    ? cita.precioCentavos
    : descuento === "otro"
      ? entradaACentavos(otroMonto)
      : Math.round((cita.precioCentavos * descuento) / 100);
  const montoValido = descuentoCentavos !== null && descuentoCentavos <= cita.precioCentavos;
  const cobrado = cita.precioCentavos - (montoValido ? descuentoCentavos : 0);
  // El adelanto ya entró por QR: en la barbería solo se cobra el resto.
  const adelanto = premio ? 0 : Math.min(cita.adelantoCentavos ?? 0, cobrado);
  const resto = cobrado - adelanto;
  const activos = barberos.data?.filter((b) => b.activo) ?? [];
  // Si el reservado ya no está activo igual se muestra, para no perderlo de vista.
  const opcionesBarbero = activos.some((b) => b.id === cita.barbero.id) ? activos : [{ id: cita.barbero.id, nombre: cita.barbero.nombre }, ...activos];

  const confirmar = () => {
    if (!montoValido) return;
    cerrar.mutate(
      {
        reservaId: cita.reservaId,
        datos: premio
          ? { barberoId, metodo, descuentoCentavos: 0, descuentoPor: null, usarPremio: true }
          : { barberoId, metodo, descuentoCentavos: descuentoCentavos ?? 0, descuentoPor: (descuentoCentavos ?? 0) > 0 ? descuentoPor : null },
      },
      {
        onSuccess: (r) => {
          const comision = r.comisionCentavos > 0 ? ` Comisión: ${r.comisionTexto}.` : "";
          const sinCaja = !r.enCaja && r.metodo === "EFECTIVO" && !r.premioUsado ? " Ojo: no había caja abierta." : "";
          const t = r.tarjeta;
          const sello = !t ? "" : r.premioUsado ? " Premio usado: la tarjeta vuelve a empezar." : ` Sumó un sello: ${t.sellos}/${t.meta}.`;
          avisar(`${r.premioUsado ? "Cita cerrada con premio." : `Cita cerrada: ${r.cobradoTexto} cobrados${r.adelantoCentavos ? ` (${r.restoTexto} ahora + adelanto QR)` : ""}.`}${comision}${sello}${sinCaja}`);
          alCerrar();
        },
        onError: avisarError,
      },
    );
  };

  return (
    <Dialogo
      hoja
      abierto
      alCerrar={alCerrar}
      titulo={`Cerrar cita · ${cita.cliente}`}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={cerrar.isPending}>Cancelar</Boton>
          <Boton onClick={confirmar} cargando={cerrar.isPending} disabled={!montoValido || !barberoId} className="flex-1 sm:flex-none">
            {premio ? "Cerrar con premio" : `Cobrar ${dinero(resto)}`}
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="-mt-1 text-sm text-tinta-suave">{cita.servicio} · {cita.hora}</p>

        <Opciones
          etiqueta="¿Quién lo atendió?"
          valor={barberoId}
          alCambiar={setBarberoId}
          opciones={opcionesBarbero.map((b) => ({ valor: b.id, texto: b.nombre }))}
        />

        {tarjeta?.premioListo && (
          <section className="flex flex-col gap-3 rounded-2xl border border-acento bg-acento-suave/40 p-4" aria-label="Premio de la tarjeta">
            <div>
              <p className="text-sm font-semibold">{cita.cliente} completó su tarjeta</p>
              <p className="text-xs text-tinta-suave">
                Premio: {tarjeta.premio.toLowerCase()}. La cita sale gratis y quien atendió cobra su comisión normal.
              </p>
            </div>
            <FilaSellos tarjeta={tarjeta} />
            <Opciones<"si" | "no">
              etiqueta="¿Usa el premio en esta cita?"
              columnas={2}
              valor={usarPremio ? "si" : "no"}
              alCambiar={(v) => setUsarPremio(v === "si")}
              opciones={[
                { valor: "si", texto: "Usar premio" },
                { valor: "no", texto: "Guardarlo" },
              ]}
            />
          </section>
        )}
        {tarjeta && !tarjeta.premioListo && (
          <p className="-mt-2 text-xs text-tinta-suave">
            Tarjeta de sellos: {tarjeta.sellos}/{tarjeta.meta}. Al cobrar suma un sello.
          </p>
        )}

        {puedeDescontar && !premio && (
          <div className="flex flex-col gap-3">
            <Opciones<Descuento>
              etiqueta="Descuento"
              columnas={4}
              valor={descuento === "otro" ? "otro" : descuento}
              alCambiar={setDescuento}
              opciones={[
                { valor: 0, texto: "Sin" },
                { valor: 10, texto: "10 %" },
                { valor: 20, texto: "20 %" },
                { valor: 50, texto: "50 %" },
              ]}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={descuento === "otro"}
                onClick={() => setDescuento("otro")}
                className={`min-h-11 shrink-0 rounded-xl border px-3.5 text-sm font-semibold ${descuento === "otro" ? "border-acento bg-acento-suave text-acento-oscuro" : "border-linea bg-papel text-tinta-suave"}`}
              >
                Otro monto
              </button>
              {descuento === "otro" && (
                <input
                  autoFocus
                  inputMode="decimal"
                  aria-label={`Descuento en ${moneda}`}
                  placeholder="0"
                  value={otroMonto}
                  onChange={(e) => setOtroMonto(e.target.value)}
                  className="min-h-11 w-full min-w-0 rounded-xl border border-linea bg-papel px-3 text-base font-semibold tabular-nums"
                />
              )}
            </div>
            {descuento === "otro" && otroMonto !== "" && !montoValido && (
              <p className="text-xs text-peligro">Escribe un monto hasta {dinero(cita.precioCentavos)}.</p>
            )}
            {(descuentoCentavos ?? 0) > 0 && (
              <Opciones<QuienDescuenta>
                etiqueta="¿Quién dio el descuento?"
                columnas={2}
                valor={descuentoPor}
                alCambiar={setDescuentoPor}
                opciones={[
                  { valor: "dueno", texto: "Promoción del dueño" },
                  { valor: "barbero", texto: "Lo dio el barbero" },
                ]}
              />
            )}
          </div>
        )}

        {!premio && (
          <>
            <Opciones<MetodoCobro>
              etiqueta="¿Cómo pagó?"
              columnas={2}
              valor={metodo}
              alCambiar={setMetodo}
              opciones={[
                { valor: "EFECTIVO", texto: "Efectivo" },
                { valor: "QR", texto: "QR" },
              ]}
            />
            <p className="-mt-3 text-xs text-tinta-tenue">
              {metodo === "QR" ? "Confirma solo cuando veas el pago en el celular de la barbería." : "Se suma a lo que debe haber en la caja."}
            </p>
          </>
        )}

        <dl className="flex flex-col gap-1.5 rounded-2xl border border-linea bg-papel px-4 py-3 text-sm">
          <div className="flex justify-between"><dt className="text-tinta-suave">{cita.servicio}</dt><dd className="tabular-nums">{dinero(cita.precioCentavos)}</dd></div>
          <div className="flex justify-between">
            <dt className="text-tinta-suave">{premio ? "Premio de la tarjeta" : "Descuento"}</dt>
            <dd className="tabular-nums">{montoValido && (descuentoCentavos ?? 0) > 0 ? `− ${dinero(descuentoCentavos ?? 0)}` : "—"}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-dashed border-linea pt-2">
            <dt className="font-semibold">{adelanto > 0 ? "Total" : "Cobrado"}</dt>
            <dd className={adelanto > 0 ? "tabular-nums font-semibold" : "font-cifra text-2xl"}>{dinero(cobrado)}</dd>
          </div>
          {adelanto > 0 && (
            <>
              <div className="flex justify-between"><dt className="text-tinta-suave">Adelanto pagado por QR</dt><dd className="tabular-nums">− {dinero(adelanto)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-dashed border-linea pt-2">
                <dt className="font-semibold">Por cobrar ahora</dt>
                <dd className="font-cifra text-2xl">{dinero(resto)}</dd>
              </div>
            </>
          )}
        </dl>
      </div>
    </Dialogo>
  );
}
