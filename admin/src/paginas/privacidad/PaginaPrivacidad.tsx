import type { DetallePrivacidad, EstadoPrivacidad, ResumenPrivacidad } from "@bar/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { pedirAdmin } from "../../core/api/cliente";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo, Selector } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const ruta = "/privacidad/solicitudes";
const clave = ["solicitudes-privacidad"];
const estados: Record<EstadoPrivacidad, string> = {
  pendiente: "Pendiente", en_revision: "En revisión", verificada: "Verificada", resuelta: "Resuelta", rechazada: "Rechazada",
};
const tipos = { acceso: "Acceso", correccion: "Corrección", eliminacion: "Eliminación" };
const acciones: Record<EstadoPrivacidad, EstadoPrivacidad[]> = {
  pendiente: ["en_revision", "rechazada"], en_revision: ["verificada", "rechazada"],
  verificada: ["resuelta", "rechazada"], resuelta: [], rechazada: [],
};
const fecha = (valor: string) => new Date(valor).toLocaleString("es-BO");

export function PaginaPrivacidad() {
  const [filtro, setFiltro] = useState("");
  const [desde, setDesde] = useState("");
  const [id, setId] = useState("");
  const lista = useQuery({
    queryKey: [...clave, "lista", filtro, desde],
    queryFn: () => {
      const q = new URLSearchParams();
      if (filtro) q.set("estado", filtro);
      if (desde) q.set("desde", desde);
      return pedirAdmin<{ solicitudes: ResumenPrivacidad[]; siguiente: string | null }>(`${ruta}?${q}`);
    },
  });
  const consulta = useQuery({ queryKey: [...clave, "detalle", id], queryFn: () => pedirAdmin<DetallePrivacidad>(`${ruta}/${id}`), enabled: !!id });

  return (
    <section className="grid gap-5">
      <header>
        <h1 className="text-3xl font-bold">Privacidad y solicitudes</h1>
        <p className="mt-1 text-sm text-tinta-suave">Gestiona las solicitudes de las personas y revisa a qué barbería corresponde cada caso.</p>
      </header>
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <Tarjeta titulo="Solicitudes recibidas">
          <Selector etiqueta="Filtrar por estado" value={filtro} onChange={(e) => { setFiltro(e.target.value); setDesde(""); }}>
            <option value="">Todos</option>
            {Object.entries(estados).map(([valor, etiqueta]) => <option value={valor} key={valor}>{etiqueta}</option>)}
          </Selector>
          {lista.isPending && <Cargando />}
          {lista.isError && <ErrorCarga error={lista.error} alReintentar={() => void lista.refetch()} />}
          {lista.data && (
            <>
              <ul className="mt-3 divide-y divide-linea">
                {lista.data.solicitudes.map((s) => (
                  <li key={s.id}>
                    <button type="button" aria-pressed={s.id === id} onClick={() => setId(s.id)}
                      className="grid w-full gap-1 rounded-lg px-3 py-3 text-left hover:bg-papel aria-pressed:bg-papel">
                      <span className="font-semibold">{tipos[s.tipo]} · {s.referencia}</span>
                      <span className="text-sm text-tinta-suave">{s.barberia?.nombre ?? "BarberHub"} · {estados[s.estado]}</span>
                      <span className="text-xs text-tinta-suave">{fecha(s.fecha)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!lista.data.solicitudes.length && <p className="py-3 text-sm">No hay solicitudes para este filtro.</p>}
              <div className="flex flex-wrap gap-2">
                {desde && <Boton variante="secundario" onClick={() => setDesde("")}>Primera página</Boton>}
                {lista.data.siguiente && <Boton variante="secundario" onClick={() => setDesde(lista.data.siguiente ?? "")}>Página siguiente</Boton>}
              </div>
            </>
          )}
        </Tarjeta>
        {id && consulta.isPending && <Cargando />}
        {id && consulta.isError && <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />}
        {consulta.data && <Ficha key={`${id}:${consulta.data.version}`} datos={consulta.data} />}
      </div>
    </section>
  );
}

function Ficha({ datos }: { datos: DetallePrivacidad }) {
  const cache = useQueryClient();
  const invalidar = () => cache.invalidateQueries({ queryKey: clave });
  const [estado, setEstado] = useState<EstadoPrivacidad | "">("");
  const verificar = estado === "verificada";
  const puedeResponder = verificar || !!datos.verificacion;
  const guardar = useMutation({
    mutationFn: (cuerpo: object) => pedirAdmin(`${ruta}/${datos.id}`, { metodo: "PATCH", cuerpo }),
    onSuccess: invalidar,
  });
  const preparar = useMutation({
    mutationFn: (confirmar: string) => pedirAdmin(`${ruta}/${datos.id}/revision`, { metodo: "POST", cuerpo: { version: datos.version, confirmar } }),
    onSuccess: invalidar,
  });

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valores = new FormData(e.currentTarget);
    const leer = (campo: string) => String(valores.get(campo) ?? "").trim();
    guardar.mutate({
      version: datos.version, estado: estado || undefined,
      respuesta: leer("respuesta") || undefined, observacion: leer("observacion") || undefined,
      verificacion: verificar ? { metodo: leer("metodo"), nota: leer("nota") } : undefined,
    });
  }

  return (
    <Tarjeta titulo={`${tipos[datos.tipo]} · ${datos.referencia}`}>
      <p className="text-sm text-tinta-suave">{datos.barberia?.nombre ?? "BarberHub"} · {estados[datos.estado]}</p>
      <dl className="mt-3 grid min-w-0 gap-2">
        <dt className="text-sm font-semibold">Contacto declarado</dt><dd className="break-words">{datos.contacto}</dd>
        <dt className="text-sm font-semibold">Solicitud</dt><dd className="whitespace-pre-wrap break-words">{datos.descripcion}</dd>
        {datos.verificacion && <><dt className="text-sm font-semibold">Verificación registrada</dt>
          <dd className="break-words">{datos.verificacion.metodo === "presencial" ? "Presencial" : "Canal preexistente"} · {datos.verificacion.nota}</dd></>}
      </dl>
      <h3 className="mt-5 text-sm font-semibold">Buzón seguro</h3>
      {datos.mensajes.length === 0 && <p className="text-sm text-tinta-suave">No hay mensajes todavía.</p>}
      <ul className="divide-y divide-linea">
        {datos.mensajes.map((m, i) => <li className="py-2" key={i}>
          <p className="text-xs text-tinta-suave">{m.autor === "equipo" ? "BarberHub" : "Solicitante"} · {fecha(m.fecha)}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{m.texto}</p>
        </li>)}
      </ul>
      <h3 className="mt-5 text-sm font-semibold">Observaciones internas</h3>
      <ul className="divide-y divide-linea">
        {datos.observaciones.map((m, i) => <li className="py-2 text-sm" key={i}>
          <p className="text-xs text-tinta-suave">{fecha(m.fecha)}</p>
          <p className="whitespace-pre-wrap break-words">{m.texto}</p>
        </li>)}
      </ul>
      <form aria-label="Gestionar solicitud" className="mt-4 grid gap-3" onSubmit={enviar}>
        <fieldset disabled={guardar.isPending || preparar.isPending} className="grid gap-3">
          <legend className="mb-2 font-semibold">Gestionar solicitud</legend>
          <Selector etiqueta="Nuevo estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoPrivacidad | "")}>
            <option value="">Mantener estado</option>
            {acciones[datos.estado].map((valor) => <option value={valor} key={valor}>{estados[valor]}</option>)}
          </Selector>
          {verificar && <>
            <p className="text-sm">Registra la verificación solo después de comprobar identidad y titularidad o representación. El código del buzón y el contacto declarado no acreditan identidad.</p>
            <Selector etiqueta="Método de verificación" name="metodo" required>
              <option value="">Selecciona un método</option>
              <option value="canal_preexistente">Canal registrado previamente</option>
              <option value="presencial">Verificación presencial</option>
            </Selector>
            <Campo etiqueta="Referencia interna de la verificación" name="nota" minLength={10} maxLength={240} required
              ayuda="Describe la comprobación y el alcance. No copies documentos de identidad." />
          </>}
          {puedeResponder && <AreaTexto etiqueta="Respuesta para el solicitante" name="respuesta" maxLength={1000} required={estado === "resuelta"}
            ayuda="Usa este buzón para avances e instrucciones. No compartas documentos ni datos personales de reservas." />}
          <AreaTexto etiqueta="Observación interna" name="observacion" maxLength={1000} />
          <div><Boton type="submit" cargando={guardar.isPending}>Guardar cambios</Boton></div>
        </fieldset>
      </form>
      {guardar.isError && <ErrorCarga error={guardar.error} alReintentar={() => void invalidar()} />}
      {datos.tipo === "eliminacion" && datos.estado === "verificada" && datos.barberia && datos.contacto.startsWith("+") && (
        <form aria-label="Revisión de eliminación" className="mt-5 grid gap-3 border-t border-linea pt-4" onSubmit={(e) => {
          e.preventDefault();
          preparar.mutate(String(new FormData(e.currentTarget).get("confirmar")));
        }}>
          <h3 className="font-semibold">Revisión de dependencias</h3>
          <p className="text-sm">El informe cuenta los registros asociados al teléfono en esta barbería. No elimina ni anonimiza datos.</p>
          <Campo etiqueta="Escribe PREPARAR para confirmar" name="confirmar" pattern="PREPARAR" required />
          <div><Boton type="submit" variante="secundario" cargando={preparar.isPending} disabled={guardar.isPending}>Preparar revisión</Boton></div>
        </form>
      )}
      {preparar.isError && <ErrorCarga error={preparar.error} alReintentar={() => void invalidar()} />}
      {datos.revision && (
        <section className="mt-4 text-sm" aria-label="Resultado de la revisión">
          <h3 className="font-semibold">Revisión del {fecha(datos.revision.fecha)}</h3>
          <p>{datos.revision.reservas} reservas ({datos.revision.reservasVigentes} vigentes), {datos.revision.cobros} cobros, {datos.revision.sellos} movimientos de sellos, {datos.revision.mensajesWhatsapp} mensajes y {datos.revision.conversacionesWhatsapp} conversaciones.</p>
          <p>Antes de actuar, revisa la conservación aplicable, auditoría, copias de seguridad y datos de proveedores.</p>
        </section>
      )}
    </Tarjeta>
  );
}
