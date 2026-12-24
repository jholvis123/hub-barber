import type { AjustesWhatsappAdmin, PlantillaMetaWhatsapp } from "@bar/shared";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { pedirAdmin } from "../../core/api/cliente";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const usos = {
  confirmacion: "Confirmación", recordatorio: "Recordatorio", cancelacion: "Cancelación",
  equipo: "Avisos al equipo", cierreCaja: "Cierre de caja", sellos: "Sellos", redes: "Recordatorio de redes",
} as const;
const estados: Record<string, string> = {
  APPROVED: "Aprobada", PENDING: "En revisión", REJECTED: "Rechazada", PAUSED: "Pausada", DISABLED: "Deshabilitada",
};
const destinos = Object.keys(usos) as (keyof typeof usos)[];
type Asignaciones = AjustesWhatsappAdmin["plantillas"];

export function PlantillasMetaWhatsapp({ barberiaId, valores }: { barberiaId: string; valores: Asignaciones }) {
  const ruta = `/barberias/${barberiaId}/whatsapp/plantillas-meta`;
  const cache = useQueryClient();
  const clave = ["whatsapp-plantillas", barberiaId];
  const tituloCrear = useId();
  const tituloAsociar = useId();
  const [idioma, setIdioma] = useState(valores.idioma);
  const consulta = useInfiniteQuery({
    queryKey: clave,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => pedirAdmin<{ plantillas: PlantillaMetaWhatsapp[]; proxima: string | null }>(
      pageParam ? `${ruta}?${new URLSearchParams({ desde: pageParam })}` : ruta,
    ),
    getNextPageParam: (pagina) => pagina.proxima ?? undefined,
    refetchOnWindowFocus: false,
  });
  const crear = useMutation({
    mutationFn: (cuerpo: Record<string, FormDataEntryValue>) => pedirAdmin<{ estado: string }>(ruta, { metodo: "POST", cuerpo }),
    onSuccess: async ({ estado }) => {
      avisar(`Estado informado por Meta: ${estados[estado] ?? estado}`);
      await cache.invalidateQueries({ queryKey: clave });
    },
    onError: avisarError,
  });
  const asociar = useMutation({
    mutationFn: (cuerpo: Asignaciones) => pedirAdmin(`${ruta}/asociar`, { metodo: "POST", cuerpo }),
    onSuccess: async () => { avisar("Asociaciones guardadas"); await cache.invalidateQueries({ queryKey: ["whatsapp", barberiaId] }); },
    onError: avisarError,
  });
  const filas = consulta.data?.pages.flatMap((p) => p.plantillas) ?? [];
  const idiomas = [...new Set([valores.idioma, ...filas.map((f) => f.idioma)])];

  return <Tarjeta titulo="Plantillas de WhatsApp" descripcion="Consulta su estado en Meta y elige cuáles usar en los avisos de la barbería.">
    <div className="grid gap-4">
      {consulta.isPending && <Cargando texto="Consultando plantillas en Meta…" />}
      {consulta.isError && <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />}
      {consulta.data && <>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" cargando={consulta.isRefetching} onClick={() => void consulta.refetch()}>Actualizar estados</Boton>
          {consulta.hasNextPage && <Boton variante="secundario" cargando={consulta.isFetchingNextPage}
            onClick={() => void consulta.fetchNextPage()}>Cargar más plantillas</Boton>}
        </div>
        {filas.length ? <ul className="grid gap-2 text-sm" aria-label="Estados en Meta">
          {filas.map((p) => <li key={`${p.nombre}:${p.idioma}`} className="break-words rounded-lg border border-linea p-2">
            <strong>{p.nombre}</strong> · {p.idioma} · {estados[p.estado] ?? p.estado}
          </li>)}
        </ul> : <p className="text-sm">Meta no devolvió plantillas para esta cuenta.</p>}
        <form className="grid gap-3 rounded-lg border border-linea p-3" method="post" aria-labelledby={tituloCrear} onSubmit={(e) => {
          e.preventDefault(); crear.mutate(Object.fromEntries(new FormData(e.currentTarget)));
        }}>
          <h3 id={tituloCrear} className="font-semibold">Enviar plantilla a revisión</h3>
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${tituloCrear}-uso`}>Tipo de aviso</label>
            <select id={`${tituloCrear}-uso`} name="uso" className="rounded-md border border-linea bg-papel p-2">
              {destinos.map((uso) => <option value={uso} key={uso}>{usos[uso]}</option>)}
            </select>
          </div>
          <Campo etiqueta="Nombre de la plantilla" name="nombre" pattern="[a-z0-9_]+" maxLength={128} required />
          <Campo etiqueta="Idioma del texto (español)" name="idioma" defaultValue="es" pattern="es(_[A-Z]{2})?" required />
          <p className="text-sm text-tinta-suave">Se envía un texto de ejemplo con datos ficticios y los campos que necesita ese aviso.
            El «Recordatorio de redes» va como plantilla de Marketing, con la tarjeta de redes de ejemplo y sus botones: Meta cobra cada envío.</p>
          <div><Boton type="submit" cargando={crear.isPending}>Enviar a revisión</Boton></div>
        </form>
        <form className="grid gap-3 rounded-lg border border-linea p-3" method="post" aria-labelledby={tituloAsociar} onSubmit={(e) => {
          e.preventDefault();
          const campos = new FormData(e.currentTarget);
          const seleccion = Object.fromEntries(destinos.map((uso) => [uso, String(campos.get(uso) ?? "") || null]));
          asociar.mutate({ ...valores, ...seleccion, idioma });
        }}>
          <h3 id={tituloAsociar} className="font-semibold">Asociar plantillas a los avisos</h3>
          <div className="grid gap-1 text-sm">
            <label htmlFor={`${tituloAsociar}-idioma`}>Idioma de los avisos</label>
            <select id={`${tituloAsociar}-idioma`} name="idioma" value={idioma} onChange={(e) => setIdioma(e.target.value)} className="rounded-md border border-linea bg-papel p-2">
              {idiomas.map((valor) => <option key={valor}>{valor}</option>)}
            </select>
          </div>
          <div key={idioma} className="grid gap-2 sm:grid-cols-2">
            {destinos.map((uso) => {
              // La de redes es de Marketing, con imagen y botones; las demás, de utilidad y solo texto.
              const candidatas = filas.filter((p) => p.idioma === idioma && p.estado === "APPROVED" && (uso === "redes"
                ? p.categoria === "MARKETING" && p.forma === "redes" && p.parametros === 2
                : p.categoria === "UTILITY" && !p.forma && p.parametros === (uso === "cierreCaja" ? 5 : 4)));
              const actual = idioma === valores.idioma ? valores[uso] : null;
              return <div key={uso} className="grid min-w-0 gap-1 text-sm">
                <label htmlFor={`${tituloAsociar}-${uso}`}>{usos[uso]}</label>
                <select id={`${tituloAsociar}-${uso}`} name={uso} className="w-full rounded-md border border-linea bg-papel p-2" defaultValue={actual ?? ""}>
                  <option value="">Sin plantilla</option>
                  {actual && !candidatas.some((p) => p.nombre === actual) && <option value={actual}>{actual} (revisar estado)</option>}
                  {candidatas.map((p) => <option key={p.nombre} value={p.nombre}>{p.nombre}</option>)}
                </select>
              </div>;
            })}
          </div>
          <div><Boton type="submit" cargando={asociar.isPending}>Guardar asociaciones</Boton></div>
        </form>
      </>}
    </div>
  </Tarjeta>;
}
