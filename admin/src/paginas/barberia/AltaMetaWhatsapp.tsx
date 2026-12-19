import type { WhatsappAdmin } from "@bar/shared";
import { useEffect, useRef, useState } from "react";
import { useAltaMetaWhatsapp } from "../../core/consultas/whatsapp";
import { abrirAltaMeta, cargarMeta } from "../../core/whatsapp/alta-meta";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";

type AltaPreparada = { estado: string; sdk: Awaited<ReturnType<typeof cargarMeta>> };

export function AltaMetaWhatsapp({ barberiaId, datos }: { barberiaId: string; datos: WhatsappAdmin }) {
  const alta = useAltaMetaWhatsapp(barberiaId);
  const [preparada, setPreparada] = useState<AltaPreparada>();
  const [coexistencia, setCoexistencia] = useState(false);
  const [pin, setPin] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const { configuracion, pendientes } = datos.altaMeta ?? {
    configuracion: null, pendientes: ["Actualizar la API del panel para consultar Embedded Signup"],
  };
  const vinculada = datos.origen === "meta" && datos.estado !== "revocada";

  async function preparar() {
    if (!configuracion) return;
    setOcupada(true);
    try {
      const [sdk, { estado }] = await Promise.all([cargarMeta(configuracion), alta.iniciar.mutateAsync()]);
      setPreparada({ sdk, estado });
    } catch (error) {
      avisarError(error);
    } finally {
      setOcupada(false);
    }
  }

  async function autorizar() {
    if (!configuracion || !preparada || control.current) return;
    const intento = new AbortController();
    control.current = intento;
    setOcupada(true);
    try {
      const activos = await abrirAltaMeta(preparada.sdk, configuracion, coexistencia, intento.signal);
      await alta.completar.mutateAsync({ ...activos, estado: preparada.estado, pin: !coexistencia && pin ? pin : undefined });
      if (!intento.signal.aborted) avisar("Cuenta de Meta vinculada. Revisa la habilitación de mensajería en WhatsApp Manager.");
    } catch (error) {
      if (!intento.signal.aborted) avisarError(error);
    } finally {
      control.current = null;
      alta.completar.reset();
      setPreparada(undefined);
      setPin("");
      setOcupada(false);
    }
  }

  return <div className="mt-3 grid gap-3">
    {vinculada && <p className="text-sm">Vinculada mediante Meta{datos.coexistencia ? " · Coexistencia confirmada" : " · Cloud API"}.
      La habilitación de mensajería y la facturación se consultan en WhatsApp Manager.</p>}
    {datos.desuscripcionPendiente && <p role="status" className="text-sm">Desconectada en BarberHub. Meta todavía no confirmó la retirada del webhook.</p>}
    {!configuracion?.coexistencia && !datos.coexistencia && <p className="text-sm text-tinta-suave">La coexistencia con la aplicación WhatsApp Business está pendiente de habilitación.</p>}
    {!configuracion && <div className="text-sm text-tinta-suave">
      <p>La autorización desde el panel está pendiente de:</p>
      <ul className="ml-5 list-disc">{pendientes.map((motivo) => <li key={motivo}>{motivo}</li>)}</ul>
    </div>}
    {configuracion && !preparada && <div><Boton type="button" cargando={ocupada} onClick={() => void preparar()}>
      {datos.phoneNumberId && datos.estado !== "revocada" ? "Reconectar WhatsApp Business" : "Conectar WhatsApp Business"}
    </Boton></div>}
    {preparada && <div className="grid gap-2" aria-label="Autorización con Meta">
      {configuracion?.coexistencia && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" disabled={ocupada} checked={coexistencia} onChange={(e) => setCoexistencia(e.target.checked)} />
        Conservar mi aplicación WhatsApp Business si el número es elegible
      </label>}
      {!coexistencia && <Campo etiqueta="PIN de verificación en dos pasos (para un número por registrar)"
        name="pin-meta" type="password" autoComplete="off" inputMode="numeric" maxLength={6} disabled={ocupada}
        value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />}
      <div className="flex flex-wrap gap-2">
        <Boton type="button" cargando={ocupada} disabled={pin.length > 0 && pin.length !== 6 && !coexistencia}
          onClick={() => void autorizar()}>Continuar en Meta</Boton>
        <Boton type="button" variante="secundario" disabled={alta.completar.isPending} onClick={() => {
          control.current?.abort(); setPreparada(undefined); setPin("");
        }}>Salir de la autorización</Boton>
      </div>
    </div>}
    {(vinculada || datos.desuscripcionPendiente) && !ocupada && !confirmar && <div>
      <Boton type="button" variante="secundario" onClick={() => setConfirmar(true)}>
        {datos.desuscripcionPendiente ? "Reintentar desconexión en Meta" : "Desconectar WhatsApp Business"}
      </Boton>
    </div>}
    {confirmar && <div className="rounded-lg border border-linea bg-papel p-3 text-sm">
      <p className="mb-2">Se retirará la suscripción al webhook y se eliminará la credencial guardada en BarberHub.</p>
      <div className="flex flex-wrap gap-2">
        <Boton type="button" variante="secundario" disabled={alta.desconectar.isPending} onClick={() => setConfirmar(false)}>Conservar conexión</Boton>
        <Boton type="button" cargando={alta.desconectar.isPending} onClick={() => alta.desconectar.mutate(undefined, {
          onSuccess: ({ estado }) => {
            setConfirmar(false);
            avisar(estado === "pendiente-meta" ? "Se detuvo el uso en BarberHub; falta retirar la suscripción en Meta." : "Cuenta desvinculada");
          }, onError: avisarError,
        })}>Confirmar desconexión</Boton>
      </div>
    </div>}
  </div>;
}
