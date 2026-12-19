import type { BarberiaAdmin, CambiosBarberiaDueno } from "@bar/shared";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useActualizarBarberia } from "../../core/consultas/barberias";
import { useSalir, useSesion } from "../../core/consultas/use-sesion";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { useBarberiaActual } from "../barberia/MarcoBarberia";
import { TarjetaUbicacion } from "../barberia/TarjetaUbicacion";
import { SeccionWhatsapp } from "../barberia/SeccionWhatsapp";
import { SelectorColor } from "../barberias/FormularioBarberia";
import { CambiarContrasena } from "../cuenta/PaginaCuenta";

/** Ajustes del dueño: datos que puede cambiar, enlace de reserva y su cuenta. */
export function PaginaAjustes() {
  const b = useBarberiaActual();
  const { data: admin } = useSesion();
  const salir = useSalir();
  const navegar = useNavigate();

  return (
    <div className="flex flex-col gap-5">
      <Encabezado titulo="Ajustes" subtitulo="Edita los datos de tu barbería, el enlace de reservas y tu cuenta." />
      <EnlaceReserva url={b.urlReserva} nombre={b.nombre} />
      <FormularioDueno key={JSON.stringify([b.nombre, b.direccion, b.marca, b.pedirServicio, b.whatsappDueno])} barberia={b} />
      <TarjetaUbicacion barberia={b} />
      <SeccionWhatsapp key={b.id} barberiaId={b.id} />
      <CambiarContrasena />
      <Tarjeta titulo="Tu cuenta" descripcion={admin ? `${admin.nombre} · ${admin.correo}` : undefined}>
        <Boton variante="secundario" className="w-full sm:w-auto" onClick={() => salir.mutate(false, { onSettled: () => navegar("/entrar", { replace: true }) })}>
          Cerrar sesión
        </Boton>
      </Tarjeta>
    </div>
  );
}

function EnlaceReserva({ url, nombre }: { url: string; nombre: string }) {
  const compartir = () => {
    if (navigator.share) void navigator.share({ title: nombre, text: `Reserva tu cita en ${nombre}`, url }).catch(() => {});
    else void navigator.clipboard.writeText(url).then(() => avisar("Enlace copiado"));
  };
  return (
    <Tarjeta titulo="Enlace de reserva" descripcion="Compártelo en tus redes o estados de WhatsApp.">
      <p className="mb-3 truncate rounded-lg bg-papel px-3 py-2 font-mono text-xs">{url}</p>
      <div className="grid grid-cols-2 gap-2">
        <Boton variante="secundario" onClick={() => void navigator.clipboard.writeText(url).then(() => avisar("Enlace copiado"))}>
          Copiar
        </Boton>
        <Boton onClick={compartir}>Compartir</Boton>
      </div>
    </Tarjeta>
  );
}

function FormularioDueno({ barberia: b }: { barberia: BarberiaAdmin }) {
  const actualizar = useActualizarBarberia(b.id);
  const [v, setV] = useState({
    nombre: b.nombre,
    direccion: b.direccion ?? "",
    whatsappDueno: b.whatsappDueno ?? "",
    pedirServicio: b.pedirServicio,
    colorPrimario: b.marca.colorPrimario ?? "",
    colorFondo: b.marca.colorFondo ?? "",
    logoTexto: b.marca.logoTexto ?? "",
  });
  const cambiar = <K extends keyof typeof v>(campo: K, valor: (typeof v)[K]) => setV((p) => ({ ...p, [campo]: valor }));

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const opcional = (t: string) => (t.trim() === "" ? null : t.trim());
    const cambios: CambiosBarberiaDueno = {
      nombre: v.nombre.trim(),
      direccion: opcional(v.direccion),
      whatsappDueno: opcional(v.whatsappDueno),
      pedirServicio: v.pedirServicio,
      marca: { colorPrimario: v.colorPrimario, colorFondo: v.colorFondo, logoTexto: v.logoTexto.trim() },
    };
    actualizar.mutate(cambios, { onSuccess: () => avisar("Cambios guardados"), onError: avisarError });
  };

  return (
    <form onSubmit={enviar}>
      <Tarjeta titulo="Tu barbería">
        <div className="flex flex-col gap-4">
          <Campo etiqueta="Nombre" required minLength={2} maxLength={80} value={v.nombre} onChange={(e) => cambiar("nombre", e.target.value)} />
          <Campo etiqueta="Dirección" maxLength={160} value={v.direccion} onChange={(e) => cambiar("direccion", e.target.value)} placeholder="Opcional" />
          <Campo
            etiqueta="Tu WhatsApp"
            inputMode="tel"
            value={v.whatsappDueno}
            onChange={(e) => cambiar("whatsappDueno", e.target.value)}
            placeholder="7xxxxxxx"
            ayuda="Te avisamos de cada cita nueva, confirmada o cancelada."
          />
          <Interruptor
            activo={v.pedirServicio}
            alCambiar={(x) => cambiar("pedirServicio", x)}
            etiqueta="El cliente elige el servicio"
            descripcion="Si se apaga, el cliente solo elige barbero y hora."
          />
          <div className="grid grid-cols-2 gap-3">
            <SelectorColor etiqueta="Color principal" valor={v.colorPrimario} alCambiar={(c) => cambiar("colorPrimario", c)} />
            <SelectorColor etiqueta="Color de fondo" valor={v.colorFondo} alCambiar={(c) => cambiar("colorFondo", c)} />
          </div>
          <Campo etiqueta="Texto del logo" maxLength={12} value={v.logoTexto} onChange={(e) => cambiar("logoTexto", e.target.value)} placeholder="Opcional" />
          <Boton type="submit" cargando={actualizar.isPending} className="w-full sm:w-auto sm:self-end">
            Guardar cambios
          </Boton>
        </div>
      </Tarjeta>
    </form>
  );
}
