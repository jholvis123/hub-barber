import type { BarberiaAdmin, DatosBarberiaAdmin, EstiloBarberos, EstiloServicios } from "@bar/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { ESTILOS_BARBEROS, ESTILOS_SERVICIOS, sugerirSlug, TEMAS, ZONAS_HORARIAS } from "../../core/utilidades/barberia";
import { Campo, Selector } from "../../ui/componentes/Campo";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

export interface ValoresBarberia {
  nombre: string;
  slug: string;
  direccion: string;
  zonaHoraria: string;
  temaId: string;
  colorPrimario: string;
  colorFondo: string;
  logoTexto: string;
  pedirServicio: boolean;
  estiloServicios: EstiloServicios;
  estiloBarberos: EstiloBarberos;
  whatsappNumero: string;
  whatsappDueno: string;
  whatsappPhoneNumberId: string;
}

export function valoresIniciales(b?: BarberiaAdmin): ValoresBarberia {
  return {
    nombre: b?.nombre ?? "",
    slug: b?.slug ?? "",
    direccion: b?.direccion ?? "",
    zonaHoraria: b?.zonaHoraria ?? "America/La_Paz",
    temaId: b?.temaId ?? "base",
    colorPrimario: b?.marca.colorPrimario ?? "",
    colorFondo: b?.marca.colorFondo ?? "",
    logoTexto: b?.marca.logoTexto ?? "",
    pedirServicio: b?.pedirServicio ?? true,
    estiloServicios: b?.estiloServicios ?? "desplegable",
    estiloBarberos: b?.estiloBarberos ?? "clasico",
    whatsappNumero: b?.whatsappNumero ?? "",
    whatsappDueno: b?.whatsappDueno ?? "",
    whatsappPhoneNumberId: b?.whatsappPhoneNumberId ?? "",
  };
}

/** Valores del formulario -> cuerpo para la API. */
export function aDatos(v: ValoresBarberia): DatosBarberiaAdmin {
  const opcional = (t: string) => (t.trim() === "" ? null : t.trim());
  return {
    nombre: v.nombre.trim(),
    slug: v.slug.trim(),
    direccion: opcional(v.direccion),
    zonaHoraria: v.zonaHoraria,
    temaId: v.temaId,
    marca: { colorPrimario: v.colorPrimario, colorFondo: v.colorFondo, logoTexto: v.logoTexto.trim() },
    pedirServicio: v.pedirServicio,
    estiloServicios: v.estiloServicios,
    estiloBarberos: v.estiloBarberos,
    whatsappNumero: opcional(v.whatsappNumero),
    whatsappDueno: opcional(v.whatsappDueno),
    whatsappPhoneNumberId: opcional(v.whatsappPhoneNumberId),
  };
}

interface Props {
  inicial: ValoresBarberia;
  /** Al crear, el enlace se sugiere solo a partir del nombre. */
  esNueva?: boolean;
  alGuardar: (valores: ValoresBarberia) => void;
  pie: ReactNode;
}

export function FormularioBarberia({ inicial, esNueva = false, alGuardar, pie }: Props) {
  const [v, setV] = useState(inicial);
  const [slugTocado, setSlugTocado] = useState(!esNueva);
  const cambiar = <K extends keyof ValoresBarberia>(campo: K, valor: ValoresBarberia[K]) => setV((p) => ({ ...p, [campo]: valor }));

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    alGuardar(v);
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <Tarjeta titulo="Datos básicos">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Nombre"
            required
            minLength={2}
            maxLength={80}
            value={v.nombre}
            onChange={(e) => {
              cambiar("nombre", e.target.value);
              if (!slugTocado) cambiar("slug", sugerirSlug(e.target.value));
            }}
          />
          <Campo
            etiqueta="Enlace de reserva"
            required
            minLength={2}
            maxLength={60}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Solo minúsculas, números y guiones"
            value={v.slug}
            ayuda={`Los clientes reservan en …/${v.slug || "tu-barberia"}`}
            onChange={(e) => {
              setSlugTocado(true);
              cambiar("slug", e.target.value.toLowerCase());
            }}
          />
          <Campo etiqueta="Dirección" maxLength={160} value={v.direccion} onChange={(e) => cambiar("direccion", e.target.value)} placeholder="Opcional" />
          <Selector etiqueta="Zona horaria" value={v.zonaHoraria} onChange={(e) => cambiar("zonaHoraria", e.target.value)}>
            {ZONAS_HORARIAS.map((z) => (
              <option key={z.id} value={z.id}>
                {z.nombre}
              </option>
            ))}
          </Selector>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Apariencia" descripcion="Cómo se ve la web de reservas de esta barbería.">
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema">
          {TEMAS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={v.temaId === t.id}
              onClick={() => cambiar("temaId", t.id)}
              className={`rounded-lg border p-3 text-left transition-colors ${v.temaId === t.id ? "border-acento bg-acento-suave/50 ring-1 ring-acento" : "border-linea hover:border-tinta-tenue"}`}
            >
              <span className="mb-2 flex gap-1">
                {t.muestra.map((c) => (
                  <span key={c} className="size-5 rounded-full border border-black/10" style={{ background: c }} />
                ))}
              </span>
              <span className="block text-sm font-semibold">{t.nombre}</span>
              <span className="block text-xs text-tinta-tenue">{t.descripcion}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <SelectorColor etiqueta="Color principal" valor={v.colorPrimario} alCambiar={(c) => cambiar("colorPrimario", c)} />
          <SelectorColor etiqueta="Color de fondo" valor={v.colorFondo} alCambiar={(c) => cambiar("colorFondo", c)} />
          <Campo
            etiqueta="Texto del logo"
            maxLength={12}
            value={v.logoTexto}
            onChange={(e) => cambiar("logoTexto", e.target.value)}
            placeholder="Opcional"
            ayuda="Hasta 12 letras"
          />
        </div>
        <div className="mt-6">
          <p className="text-sm font-semibold">Fondo al elegir barbero</p>
          <p className="mb-3 text-xs text-tinta-tenue">
            {v.temaId === "nocturno" ? "El barbero flota sobre el nombre de la barbería; al cambiar, solo se mueve su cuerpo." : "Se aplica con el tema Nocturno."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Fondo al elegir barbero">
            {ESTILOS_BARBEROS.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={v.estiloBarberos === e.id}
                onClick={() => cambiar("estiloBarberos", e.id)}
                className={`flex min-w-0 gap-3 rounded-lg border p-3 text-left transition-colors ${v.estiloBarberos === e.id ? "border-acento bg-acento-suave/50 ring-1 ring-acento" : "border-linea hover:border-tinta-tenue"}`}
              >
                <EsquemaBarbero estilo={e.id} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{e.nombre}</span>
                  <span className="block text-xs text-tinta-tenue">{e.descripcion}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="mt-6">
          <p className="text-sm font-semibold">Cómo se ven los servicios</p>
          <p className="mb-3 text-xs text-tinta-tenue">Para los servicios con foto o video.</p>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Cómo se ven los servicios">
            {ESTILOS_SERVICIOS.map((e) => (
              <button
                key={e.id}
                type="button"
                role="radio"
                aria-checked={v.estiloServicios === e.id}
                onClick={() => cambiar("estiloServicios", e.id)}
                className={`flex min-w-0 gap-3 rounded-lg border p-3 text-left transition-colors ${v.estiloServicios === e.id ? "border-acento bg-acento-suave/50 ring-1 ring-acento" : "border-linea hover:border-tinta-tenue"}`}
              >
                <EsquemaEstilo estilo={e.id} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{e.nombre}</span>
                  <span className="block text-xs text-tinta-tenue">{e.descripcion}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Reservas y WhatsApp">
        <div className="flex flex-col gap-5">
          <Interruptor
            activo={v.pedirServicio}
            alCambiar={(x) => cambiar("pedirServicio", x)}
            etiqueta="El cliente elige el servicio"
            descripcion="Si se apaga, el cliente solo elige barbero y hora."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              etiqueta="Número de WhatsApp"
              inputMode="tel"
              value={v.whatsappNumero}
              onChange={(e) => cambiar("whatsappNumero", e.target.value)}
              placeholder="7xxxxxxx"
              ayuda="El número que verán los clientes."
            />
            <Campo
              etiqueta="ID del número en Meta"
              value={v.whatsappPhoneNumberId}
              onChange={(e) => cambiar("whatsappPhoneNumberId", e.target.value)}
              placeholder="Opcional"
              ayuda="Phone Number ID de WhatsApp Business, para enviar mensajes."
            />
            <Campo
              etiqueta="WhatsApp del dueño"
              inputMode="tel"
              value={v.whatsappDueno}
              onChange={(e) => cambiar("whatsappDueno", e.target.value)}
              placeholder="Opcional"
              ayuda="Recibe un aviso por cada cita nueva, confirmada o cancelada."
            />
          </div>
        </div>
      </Tarjeta>

      <div className="flex justify-end gap-2">{pie}</div>
    </form>
  );
}

export function SelectorColor({ etiqueta, valor, alCambiar }: { etiqueta: string; valor: string; alCambiar: (c: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-tinta-suave">{etiqueta}</span>
      <div className="flex h-10 items-center gap-2 rounded-lg border border-linea bg-tarjeta px-2">
        <input type="color" aria-label={etiqueta} value={valor || "#888888"} onChange={(e) => alCambiar(e.target.value.toUpperCase())} className="size-7 cursor-pointer" />
        <span className="flex-1 font-mono text-xs text-tinta-suave">{valor || "Del tema"}</span>
        {valor && (
          <button type="button" onClick={() => alCambiar("")} className="text-xs text-tinta-tenue hover:text-tinta">
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}

/** Dibujo mínimo de cada estilo, para reconocerlo de un vistazo. */
function EsquemaEstilo({ estilo }: { estilo: EstiloServicios }) {
  const fila = "h-2.5 rounded-sm bg-linea";
  return (
    <span className="flex w-14 shrink-0 flex-col gap-1 rounded-md border border-linea bg-papel p-1.5" aria-hidden="true">
      {estilo === "desplegable" ? (
        <>
          <span className={fila} />
          <span className="rounded-sm border border-acento p-0.5">
            <span className="block h-1.5 rounded-sm bg-linea" />
            <span className="mt-0.5 block h-5 rounded-sm bg-acento/40" />
          </span>
          <span className={fila} />
        </>
      ) : (
        <>
          {[0, 1].map((i) => (
            <span key={i} className="flex items-center gap-1">
              <span className="size-3 rounded-sm bg-acento/40" />
              <span className="h-1.5 flex-1 rounded-sm bg-linea" />
            </span>
          ))}
          <span className="mt-0.5 h-4 rounded-t-md bg-acento/40" />
        </>
      )}
    </span>
  );
}

/** Dibujo mínimo de cada fondo de barbero. */
function EsquemaBarbero({ estilo }: { estilo: EstiloBarberos }) {
  return (
    <span className="relative flex h-[60px] w-14 shrink-0 items-end justify-center overflow-hidden rounded-md border border-linea bg-tinta" aria-hidden="true">
      {estilo === "marquesina" && (
        <span className="absolute inset-x-0 top-2 flex flex-col gap-1">
          <span className="h-1.5 bg-acento/40" />
          <span className="h-1.5 bg-acento" />
          <span className="h-1.5 bg-acento/40" />
        </span>
      )}
      {estilo === "cintas" && (
        <>
          <span className="absolute -inset-x-2 top-4 h-2 -rotate-12 bg-acento" />
          <span className="absolute -inset-x-2 top-8 h-2 rotate-12 border border-acento/70" />
        </>
      )}
      {estilo === "anillo" && <span className="absolute top-1.5 left-1/2 size-10 -translate-x-1/2 rounded-full border-2 border-dashed border-acento" />}
      {estilo === "clasico" && <span className="absolute inset-0 bg-gradient-to-t from-tinta to-tinta-suave/60" />}
      <span className="relative mb-1 h-9 w-4 rounded-t-full bg-papel" />
    </span>
  );
}
