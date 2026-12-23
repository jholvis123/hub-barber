import type { AjustesAdelantoAdmin } from "@bar/shared";
import { useEffect, useRef, useState } from "react";
import { useCuentaCobro, useGuardarAdelanto, useQuitarQrCobro, useSubirQrCobro } from "../../core/consultas/adelantos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const MB_QR = 10;
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-BO", { day: "numeric", month: "long", year: "numeric" });

/** El QR del banco de la barbería y cuánto se adelanta para apartar una cita. Lo edita el dueño (y el superadmin). */
export function SeccionAdelantoQr({ barberiaId }: { barberiaId: string }) {
  const cuenta = useCuentaCobro(barberiaId);
  const guardar = useGuardarAdelanto(barberiaId);
  const subir = useSubirQrCobro(barberiaId);
  const quitar = useQuitarQrCobro(barberiaId);
  const entrada = useRef<HTMLInputElement>(null);
  const [a, setA] = useState<AjustesAdelantoAdmin | null>(null);
  useEffect(() => {
    if (cuenta.data) setA({ activo: cuenta.data.activo, porcentaje: cuenta.data.porcentaje, minutosPlazo: cuenta.data.minutosPlazo });
  }, [cuenta.data]);

  if (cuenta.isPending) return <Tarjeta titulo="Adelanto con QR"><Cargando /></Tarjeta>;
  if (cuenta.error) return <Tarjeta titulo="Adelanto con QR"><ErrorCarga error={cuenta.error} alReintentar={() => void cuenta.refetch()} /></Tarjeta>;
  if (!a) return null;
  const c = cuenta.data;
  const cambiado = a.activo !== c.activo || a.porcentaje !== c.porcentaje || a.minutosPlazo !== c.minutosPlazo;
  const porcentajeMal = !Number.isInteger(a.porcentaje) || a.porcentaje < 10 || a.porcentaje > 100;
  const plazoMal = !Number.isInteger(a.minutosPlazo) || a.minutosPlazo < 15 || a.minutosPlazo > 180;

  const elegir = (archivo: File | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith("image/")) return avisar("Elige una imagen del QR", "error");
    if (archivo.size > MB_QR * 1024 * 1024) return avisar(`La imagen pesa más de ${MB_QR} MB`, "error");
    subir.mutate(archivo, { onSuccess: () => avisar("QR guardado: vale por un año"), onError: avisarError });
  };

  const estado = !c.qr
    ? <Insignia tono="neutro">Sin QR</Insignia>
    : !c.qr.vigente
      ? <Insignia tono="peligro">QR vencido</Insignia>
      : c.qr.porVencer
        ? <Insignia tono="alerta">Vence pronto</Insignia>
        : <Insignia tono="exito">QR vigente</Insignia>;

  return (
    <Tarjeta
      titulo="Adelanto con QR"
      descripcion="El bot envía tu QR al cliente; él manda la foto del comprobante y tú confirmas que el dinero llegó."
      acciones={estado}
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-linea bg-papel">
            {c.qr ? <img src={c.qr.url} alt="QR de cobro" className="size-full object-contain" /> : <span className="px-4 text-center text-xs text-tinta-tenue">Sube el QR de tu banco</span>}
          </div>
          <div className="flex flex-col gap-2 text-sm">
            {c.qr ? (
              <>
                <p>Subido el {fecha(c.qr.subidoEn)}.</p>
                <p className={c.qr.vigente ? "" : "font-semibold text-peligro"}>
                  {c.qr.vigente ? `Vence el ${fecha(c.qr.venceEn)}.` : `Venció el ${fecha(c.qr.venceEn)}: las citas se confirman sin adelanto hasta que subas uno nuevo.`}
                </p>
                {c.qr.porVencer && <p className="text-xs text-alerta">Un mes antes te avisamos por WhatsApp. Sube el QR nuevo para no cortar el cobro.</p>}
              </>
            ) : (
              <p className="text-tinta-suave">Descarga el QR desde la app de tu banco (uno sin monto fijo) y súbelo aquí. Vale por un año.</p>
            )}
            <div className="mt-auto flex flex-wrap gap-2">
              <input ref={entrada} type="file" accept="image/*" hidden onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }} />
              <Boton variante={c.qr ? "secundario" : "primario"} cargando={subir.isPending} onClick={() => entrada.current?.click()}>
                {c.qr ? "Cambiar QR" : "Subir QR"}
              </Boton>
              {c.qr && (
                <ConfirmarAccion
                  titulo="¿Quitar el QR?"
                  mensaje="Sin QR las citas nuevas se confirman sin pedir adelanto."
                  textoConfirmar="Quitar"
                  peligro
                  alConfirmar={() => quitar.mutateAsync().then(() => avisar("QR quitado"), avisarError)}
                >
                  {(abrir) => <Boton variante="fantasma" onClick={abrir}>Quitar</Boton>}
                </ConfirmarAccion>
              )}
            </div>
          </div>
        </div>

        <Interruptor
          activo={a.activo}
          alCambiar={(activo) => setA({ ...a, activo })}
          etiqueta="Pedir adelanto para apartar la cita"
          descripcion={c.qr?.vigente ? "La cita queda pendiente hasta que confirmes el pago." : "Se activa cuando haya un QR vigente."}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etiqueta="Porcentaje del servicio"
            type="number" inputMode="numeric" min={10} max={100} step={5}
            value={Number.isNaN(a.porcentaje) ? "" : a.porcentaje}
            onChange={(e) => setA({ ...a, porcentaje: e.target.valueAsNumber })}
            ayuda="De 10 a 100. Se redondea hacia arriba al boliviano."
            error={porcentajeMal ? "Pon un número entre 10 y 100" : undefined}
          />
          <Campo
            etiqueta="Minutos para enviar el comprobante"
            type="number" inputMode="numeric" min={15} max={180} step={5}
            value={Number.isNaN(a.minutosPlazo) ? "" : a.minutosPlazo}
            onChange={(e) => setA({ ...a, minutosPlazo: e.target.valueAsNumber })}
            ayuda="Si no llega a tiempo, el horario se libera."
            error={plazoMal ? "Pon un número entre 15 y 180" : undefined}
          />
        </div>
        <p className="rounded-lg bg-papel px-3 py-2 text-xs text-tinta-suave">
          Al cliente se le dice antes de pagar: si cancela con más de 24 horas, tú decides si devuelves el adelanto; con menos, no se devuelve.
        </p>
        {cambiado && (
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setA({ activo: c.activo, porcentaje: c.porcentaje, minutosPlazo: c.minutosPlazo })}>Descartar</Boton>
            <Boton
              cargando={guardar.isPending}
              disabled={porcentajeMal || plazoMal}
              onClick={() => guardar.mutate(a, { onSuccess: () => avisar("Adelanto guardado"), onError: avisarError })}
            >
              Guardar
            </Boton>
          </div>
        )}
      </div>
    </Tarjeta>
  );
}
