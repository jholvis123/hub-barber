import type { EstadoSincronizacionWhatsapp, WhatsappAdmin } from "@bar/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAltaMetaWhatsapp } from "../../core/consultas/whatsapp";
import { abrirAltaMeta, cargarMeta } from "../../core/whatsapp/alta-meta";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";

type AltaPreparada = { estado: string; sdk: Awaited<ReturnType<typeof cargarMeta>> };
const estadosSync: Record<EstadoSincronizacionWhatsapp, string> = {
  "no-autorizada": "Sin autorización", pendiente: "Pendiente de iniciar", solicitada: "Solicitada",
  recibiendo: "Recibiendo cambios", completada: "Completada", rechazada: "Rechazada por Meta", "sin-confirmar": "No se confirmó la solicitud",
};

export function AltaMetaWhatsapp({ barberiaId, datos }: { barberiaId: string; datos: WhatsappAdmin }) {
  const alta = useAltaMetaWhatsapp(barberiaId);
  const [preparada, setPreparada] = useState<AltaPreparada>();
  const [coexistencia, setCoexistencia] = useState(false);
  const [consentimiento, setConsentimiento] = useState({ contactos: false, historial: false });
  const [pin, setPin] = useState("");
  const [pendiente, setPendiente] = useState<string>();
  const [pinRequerido, setPinRequerido] = useState(false);
  const [progreso, setProgreso] = useState("");
  const [ocupada, setOcupada] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const { configuracion, pendientes } = datos.altaMeta ?? {
    configuracion: null, pendientes: ["Actualizar la API del panel para consultar Embedded Signup"],
  };
  const vinculada = datos.origen === "meta" && datos.estado !== "revocada";
  const manualProtegida = datos.origen === "manual" && !!datos.numero && datos.estado !== "revocada";
  const migrarManual = manualProtegida;

  function actualizarResultado(resultado: { estado: "pin-requerido" } | undefined) {
    setPinRequerido(!!resultado);
    if (resultado) {
      setProgreso("Meta requiere un PIN de seis dígitos para registrar el número.");
      return;
    }
    setPendiente(undefined);
    setProgreso("Meta confirmó el número y la suscripción. Comprueba la facturación en WhatsApp Manager.");
  }

  async function preparar() {
    if (!configuracion) return;
    setOcupada(true);
    try {
      const [sdk, { estado }] = await Promise.all([cargarMeta(configuracion), alta.iniciar.mutateAsync()]);
      setPreparada({ sdk, estado });
      setProgreso("La autorización está lista para abrirse.");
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
    setProgreso("Completa los pasos en la ventana de Meta y pulsa Finalizar.");
    let recibida = false;
    try {
      const activos = await abrirAltaMeta(preparada.sdk, configuracion, coexistencia, intento.signal);
      recibida = true;
      setPendiente(preparada.estado);
      setProgreso("Comprobando el número y la suscripción con Meta…");
      const resultado = await alta.completar.mutateAsync({ ...activos, estado: preparada.estado, migrarManual,
        consentimiento: coexistencia ? consentimiento : undefined });
      if (!intento.signal.aborted) actualizarResultado(resultado);
    } catch (error) {
      if (!recibida) alta.cancelar.mutate(preparada.estado);
      if (!intento.signal.aborted) {
        setProgreso(recibida ? "El alta no se confirmó. Reintenta o abre una autorización nueva." : "No se completó la autorización.");
        avisarError(error);
      }
    } finally {
      control.current = null;
      alta.completar.reset();
      setPreparada(undefined);
      setPin("");
      setOcupada(false);
    }
  }

  async function reintentar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pendiente || ocupada) return;
    setOcupada(true);
    try { actualizarResultado(await alta.reintentar.mutateAsync({ estado: pendiente, pin: pin || undefined, migrarManual })); }
    catch (error) { avisarError(error); }
    finally { alta.reintentar.reset(); setPin(""); setOcupada(false); }
  }

  return <div className="mt-3 grid gap-3">
    {vinculada && <p className="text-sm">Vinculada mediante Meta{datos.coexistencia ? " · WhatsApp Business App" : " · Cloud API"}.
      Añade el medio de pago del negocio en <a className="underline" href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noreferrer">WhatsApp Manager</a>.</p>}
    {datos.numero && datos.estado === "verificada" && <div><Boton variante="secundario" cargando={alta.verificar.isPending}
      onClick={() => alta.verificar.mutate(undefined, { onSuccess: () => setProgreso(manualProtegida ? "Meta confirmó el acceso al número manual." : "Meta confirmó el número y la suscripción al webhook."), onError: avisarError })}>
      Verificar conexión</Boton></div>}
    {datos.desuscripcionPendiente && <p role="status" className="text-sm">Desconectada en BarberHub. Meta todavía no confirmó la retirada del webhook.</p>}
    {datos.estado === "suspendida" && <p role="status" className="text-sm">Meta suspendió Cloud API mientras se vuelve a registrar la aplicación. BarberHub reanudará los envíos cuando Meta confirme la reconexión.</p>}
    {datos.sincronizacion && <div className="grid gap-2 rounded-lg border border-linea p-3 text-sm">
      <p><strong>Sincronización:</strong> Contactos: {estadosSync[datos.sincronizacion.contactos]}. Historial: {estadosSync[datos.sincronizacion.historial]}.</p>
      <p>Meta permite solicitar los datos autorizados durante las primeras 24 horas. Actualiza la página para consultar el progreso.</p>
      <div className="flex flex-wrap gap-2">
        {Object.values(datos.sincronizacion).includes("pendiente") && <Boton variante="secundario" cargando={alta.sincronizar.isPending}
          onClick={() => alta.sincronizar.mutate("iniciar", { onSuccess: () => setProgreso("Solicitud de sincronización comprobada. Revisa su estado."), onError: avisarError })}>Iniciar sincronización autorizada</Boton>}
        {Object.values(datos.sincronizacion).some((estado) => estado !== "no-autorizada") && <Boton variante="secundario" disabled={alta.sincronizar.isPending}
          onClick={() => alta.sincronizar.mutate("retirar", { onSuccess: () => setProgreso("Se detuvo la importación de nuevos datos históricos y contactos."), onError: avisarError })}>Retirar autorización de importación</Boton>}
      </div>
    </div>}
    {!configuracion?.coexistencia && !datos.coexistencia && <p className="text-sm text-tinta-suave">La coexistencia con la aplicación WhatsApp Business está pendiente de habilitación.</p>}
    {!configuracion && <div className="text-sm text-tinta-suave">
      <p>La autorización desde el panel está pendiente de:</p>
      <ul className="ml-5 list-disc">{pendientes.map((motivo) => <li key={motivo}>{motivo}</li>)}</ul>
    </div>}
    {manualProtegida && <p className="text-sm">La conexión manual seguirá activa. Para migrarla, autoriza el mismo número y cuenta en Meta.</p>}
    <details className="rounded-lg border border-linea p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Coordinar la autorización con el propietario</summary>
      <p className="mt-2">El propietario puede asignar acceso a los activos en Meta Business Suite al usuario de Meta que opera esta ficha, usando los permisos que Meta requiere para el alta. El superadmin inicia y finaliza Embedded Signup aquí con su propia cuenta de Meta.</p>
      <p className="mt-2">Si WhatsApp Business solicita confirmación, el propietario la realiza desde su aplicación. No compartan contraseñas, códigos de inicio de sesión, tokens ni la sesión del panel.</p>
    </details>
    {configuracion && !preparada && !pendiente && (!manualProtegida || migrarManual) && <div><Boton type="button" cargando={ocupada} onClick={() => void preparar()}>
      {migrarManual ? "Autorizar migración del mismo número" : datos.origen === "meta" && datos.numero ? "Reconectar WhatsApp Business" : "Conectar WhatsApp Business"}
    </Boton></div>}
    {preparada && <div className="grid gap-2" aria-label="Autorización con Meta">
      {configuracion?.coexistencia && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" disabled={ocupada} checked={coexistencia} onChange={(e) => { setCoexistencia(e.target.checked); setConsentimiento({ contactos: false, historial: false }); }} />
        Conservar mi aplicación WhatsApp Business si el número es elegible
      </label>}
      {coexistencia && <fieldset className="grid gap-2 text-sm" disabled={ocupada}>
        <legend className="font-semibold">Importación opcional</legend>
        <p>Por defecto solo se atenderán mensajes nuevos. Elige las mismas opciones en Meta.</p>
        <label><input type="checkbox" checked={consentimiento.contactos} onChange={(e) => setConsentimiento({ ...consentimiento, contactos: e.target.checked })} />
          {" "}Autorizo sincronizar los contactos de WhatsApp Business.</label>
        <label><input type="checkbox" checked={consentimiento.historial} onChange={(e) => setConsentimiento({ ...consentimiento, historial: e.target.checked })} />
          {" "}Autorizo importar el historial de texto que también decida compartir en Meta.</label>
      </fieldset>}
      <div className="flex flex-wrap gap-2">
        <Boton type="button" cargando={ocupada}
          onClick={() => void autorizar()}>Continuar en Meta</Boton>
        <Boton type="button" variante="secundario" disabled={alta.completar.isPending} onClick={() => {
          control.current?.abort();
          if (!control.current) alta.cancelar.mutate(preparada.estado);
          setPreparada(undefined); setPin("");
        }}>Salir de la autorización</Boton>
      </div>
    </div>}
    {pendiente && !preparada && <form method="post" aria-label="Completar registro de WhatsApp" className="grid gap-2" onSubmit={reintentar}>
      {pinRequerido && <Campo etiqueta="PIN de verificación en dos pasos" ayuda="Elige un PIN de seis dígitos y consérvalo en un lugar seguro. Si el número ya tiene PIN, usa el actual."
        name="pin-meta" type="password" autoComplete="new-password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required disabled={ocupada}
        value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />}
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={ocupada}>{pinRequerido ? "Registrar número" : "Reintentar comprobación"}</Boton>
        <Boton type="button" variante="secundario" disabled={ocupada || alta.cancelar.isPending} onClick={() => alta.cancelar.mutate(pendiente, {
          onSuccess: () => { setPendiente(undefined); setPinRequerido(false); setPin(""); setProgreso("Se cerró la autorización pendiente en BarberHub."); },
          onError: avisarError,
        })}>Cerrar intento</Boton>
      </div>
    </form>}
    <p role="status" className="text-sm">{progreso}</p>
    {(vinculada || datos.desuscripcionPendiente) && !ocupada && !preparada && !pendiente && !confirmar && <div>
      <Boton type="button" variante="secundario" onClick={() => setConfirmar(true)}>
        {datos.desuscripcionPendiente ? "Reintentar desconexión en Meta" : "Desconectar WhatsApp Business"}
      </Boton>
    </div>}
    {confirmar && <div className="rounded-lg border border-linea bg-papel p-3 text-sm">
      <p className="mb-2">BarberHub dejará de usar el número. Si la cuenta tiene otros números, conservará la suscripción compartida de Meta.</p>
      <div className="flex flex-wrap gap-2">
        <Boton type="button" variante="secundario" disabled={alta.desconectar.isPending} onClick={() => setConfirmar(false)}>Conservar conexión</Boton>
        <Boton type="button" cargando={alta.desconectar.isPending} onClick={() => alta.desconectar.mutate(undefined, {
          onSuccess: ({ estado }) => {
            setConfirmar(false);
            avisar(estado === "pendiente-meta" ? "Se detuvo el uso en BarberHub; falta retirar la suscripción en Meta."
              : estado === "compartida" ? "Número desvinculado. La suscripción compartida se conserva." : "Cuenta desvinculada");
          }, onError: avisarError,
        })}>Confirmar desconexión</Boton>
      </div>
    </div>}
  </div>;
}
