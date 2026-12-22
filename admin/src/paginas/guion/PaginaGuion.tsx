import { useEffect, useMemo, useState } from "react";
import { guionApi, type ContenidoGuion, type ResultadoPruebas, type SituacionGuionVista, type VistaPrevia } from "../../core/api/guion-bot";
import { useBarberias } from "../../core/consultas/barberias";
import { useDescartarGuion, useGuardarGuion, useGuion, useProbarGuion, usePublicarGuion } from "../../core/consultas/guion-bot";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo, Selector } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { TelefonoWhatsapp } from "./TelefonoWhatsapp";

/** Editor del guion general: todas las barberías responden con estos textos y cada una pone sus datos en su ficha. */
export function PaginaGuion() {
  const guion = useGuion();
  if (guion.isPending) return <Cargando />;
  if (guion.isError) return <ErrorCarga error={guion.error} alReintentar={() => void guion.refetch()} />;
  return <Editor key={`${guion.data.borrador?.version ?? "p"}-${guion.data.borrador?.actualizadoEn ?? guion.data.publicada?.version}`} datos={guion.data} />;
}

function Editor({ datos }: { datos: NonNullable<ReturnType<typeof useGuion>["data"]> }) {
  const [contenido, setContenido] = useState<ContenidoGuion>(datos.contenido);
  const [elegida, setElegida] = useState(datos.situaciones.find((s) => !s.motor)?.id ?? "");
  const [variante, setVariante] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const [barberiaId, setBarberiaId] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [pruebas, setPruebas] = useState<ResultadoPruebas | null>(null);
  const guardar = useGuardarGuion();
  const descartar = useDescartarGuion();
  const probar = useProbarGuion();
  const sucio = JSON.stringify(contenido) !== JSON.stringify(datos.contenido);
  const nombreBarberia = useBarberias().data?.find((b) => b.id === barberiaId)?.nombre ?? "Barbería de ejemplo";

  const situaciones = useMemo(() => mezclar(datos.situaciones, contenido), [datos.situaciones, contenido]);
  const s = situaciones.find((x) => x.id === elegida) ?? situaciones[0]!;
  const v = s.variantes.find((x) => x.id === variante) ?? s.variantes[0];
  const familias = Object.entries(datos.familias);
  const visibles = situaciones.filter((x) => !filtro || `${x.titulo} ${x.frases.join(" ")}`.toLowerCase().includes(filtro.toLowerCase()));

  const ajustar = (cambio: (previo: ContenidoGuion["situaciones"][string]) => ContenidoGuion["situaciones"][string]) =>
    setContenido((c) => ({ situaciones: { ...c.situaciones, [s.id]: cambio(c.situaciones[s.id] ?? {}) } }));
  const ajustarVariante = (campo: "texto" | "botones" | "enlace" | "pie" | "foto", valor: unknown) => v && ajustar((p) => ({
    ...p, variantes: { ...p.variantes, [v.id]: { ...p.variantes?.[v.id], [campo]: valor } },
  }));
  const restaurarVariante = () => v && ajustar((p) => {
    const { [v.id]: _, ...resto } = p.variantes ?? {};
    return { ...p, variantes: resto };
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-tinta-suave">
          {datos.publicada ? <>Publicado: <strong>versión {datos.publicada.version}</strong></> : "Aún no se publicó: el bot usa los textos por defecto."}
          {datos.borrador && <> · <Insignia tono="alerta">Borrador sin publicar</Insignia></>}
          {sucio && <> · <Insignia tono="acento">Cambios sin guardar</Insignia></>}
        </p>
        {datos.borrador && !sucio && (
          <ConfirmarAccion titulo="Descartar el borrador" mensaje="Se pierden los cambios sin publicar." textoConfirmar="Descartar" peligro
            alConfirmar={() => descartar.mutateAsync().then(() => avisar("Borrador descartado"), avisarError)}>
            {(abrir) => <Boton variante="fantasma" pequeno onClick={abrir}>Descartar borrador</Boton>}
          </ConfirmarAccion>
        )}
        <Boton variante="secundario" pequeno cargando={probar.isPending}
          onClick={() => probar.mutate(contenido, { onSuccess: setPruebas, onError: avisarError })}>Probar el guion</Boton>
        <Boton variante="secundario" pequeno disabled={!sucio} cargando={guardar.isPending}
          onClick={() => guardar.mutate(contenido, { onSuccess: () => avisar("Borrador guardado"), onError: avisarError })}>Guardar borrador</Boton>
        <Boton pequeno disabled={sucio || !datos.borrador} onClick={() => setPublicando(true)}
          title={sucio ? "Guarda el borrador antes de publicar" : undefined}>Publicar</Boton>
      </div>

      {pruebas && <ResultadoDePruebas r={pruebas} alElegir={(id) => { setElegida(id); setVariante(null); }} alCerrar={() => setPruebas(null)} />}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_360px]">
        <Tarjeta sinRelleno className="max-h-[78vh] overflow-y-auto">
          <div className="sticky top-0 z-10 border-b border-linea bg-tarjeta p-3">
            <Campo etiqueta="Buscar situación o frase" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="horario, tarjeta…" />
          </div>
          {familias.map(([familia, nombre]) => {
            const lista = visibles.filter((x) => x.familia === familia);
            if (!lista.length) return null;
            return (
              <div key={familia} className="border-b border-linea last:border-0">
                <p className="px-3 pt-3 text-[11px] font-semibold uppercase tracking-wide text-tinta-tenue">{familia}. {nombre}</p>
                <ul className="p-1.5">
                  {lista.map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => { setElegida(x.id); setVariante(null); }}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${x.id === s.id ? "bg-acento-suave font-semibold text-acento-oscuro" : "hover:bg-papel"}`}>
                        <span className="min-w-0 flex-1 truncate">{x.titulo}</span>
                        {x.motor ? <Insignia>motor</Insignia> : !x.activa ? <Insignia tono="peligro">apagada</Insignia>
                          : x.variantes.some((y) => y.editada) ? <Insignia tono="acento">editada</Insignia> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Tarjeta>

        <div className="flex min-w-0 flex-col gap-4">
          <Tarjeta titulo={s.titulo} descripcion={s.motor ? "La responde el motor de citas: aquí solo se muestra cómo la detecta."
            : s.equipo ? "Mensaje para el barbero o el dueño." : s.soloBoton ? "Se llega tocando un botón, no escribiendo." : "Cuando el cliente escribe algo así."}
            acciones={!s.motor && (s.id !== "persona" && s.id !== "queja") ? (
              <Interruptor etiqueta="Activa" activo={s.activa} alCambiar={(on) => ajustar((p) => ({ ...p, activa: on }))} />
            ) : undefined}>
            <div className="flex flex-col gap-3">
              {s.frases.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold text-tinta-suave">Frases de ejemplo</p>
                  <div className="flex flex-wrap gap-1.5">
                    {s.frases.map((f) => <span key={f} className="rounded-full bg-papel px-2 py-0.5 text-xs">{f}</span>)}
                    {s.frasesExtra.map((f) => (
                      <button key={f} type="button" title="Quitar esta frase" onClick={() => ajustar((p) => ({ ...p, frasesExtra: (p.frasesExtra ?? []).filter((y) => y !== f) }))}
                        className="rounded-full bg-acento-suave px-2 py-0.5 text-xs text-acento-oscuro">{f} ×</button>
                    ))}
                  </div>
                </div>
              )}
              {!s.motor && !s.equipo && !s.soloBoton && <NuevaFrase alAgregar={(f) => ajustar((p) => ({ ...p, frasesExtra: [...new Set([...(p.frasesExtra ?? []), f])] }))} />}
            </div>
          </Tarjeta>

          {!s.motor && v && (
            <Tarjeta titulo="Respuesta" descripcion={v.cuando}
              acciones={v.editada ? <Boton variante="fantasma" pequeno onClick={restaurarVariante}>Volver al texto original</Boton> : undefined}>
              <div className="flex flex-col gap-4">
                {s.variantes.length > 1 && (
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Variantes">
                    {s.variantes.map((x) => (
                      <button key={x.id} type="button" role="tab" aria-selected={x.id === v.id} onClick={() => setVariante(x.id)}
                        className={`rounded-full border px-3 py-1 text-xs ${x.id === v.id ? "border-acento bg-acento-suave font-semibold text-acento-oscuro" : "border-linea"}`}>
                        {x.nombre}{x.editada ? " •" : ""}
                      </button>
                    ))}
                  </div>
                )}
                <AreaTexto etiqueta="Texto" rows={6} maxLength={1000} value={v.texto} onChange={(e) => ajustarVariante("texto", e.target.value)}
                  ayuda={v.accion === "silencio" ? "Esta variante no manda nada: el bot se queda callado." : undefined} />
                {s.variables.length > 0 && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-tinta-suave">Datos que puedes usar (toca para insertar)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {s.variables.map((n) => (
                        <button key={n} type="button" title={datos.variables[n]} onClick={() => ajustarVariante("texto", `${v.texto}{${n}}`)}
                          className="rounded-md border border-linea px-1.5 py-0.5 font-mono text-[11px] hover:bg-papel">{`{${n}}`}</button>
                      ))}
                    </div>
                  </div>
                )}
                {v.botones.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {v.botones.map((b, i) => (
                      <Campo key={b.id} etiqueta={`Botón ${i + 1}${b.funcion ? " (si está activo)" : ""}`} maxLength={20} value={b.titulo}
                        ayuda={`${[...b.titulo].length}/20`}
                        onChange={(e) => ajustarVariante("botones", v.botones.map((y, j) => (j === i ? e.target.value : y.titulo)))} />
                    ))}
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  {v.enlace && <Campo etiqueta="Texto del enlace" maxLength={20} value={v.enlace.titulo} ayuda={`${[...v.enlace.titulo].length}/20`}
                    onChange={(e) => ajustarVariante("enlace", e.target.value)} />}
                  {v.pie !== undefined && <Campo etiqueta="Pie (texto gris)" maxLength={60} value={v.pie} onChange={(e) => ajustarVariante("pie", e.target.value)} />}
                </div>
                {v.foto && <Interruptor etiqueta="Mostrar foto" descripcion="Si la barbería tiene la foto cargada y las imágenes activas."
                  activo={contenido.situaciones[s.id]?.variantes?.[v.id]?.foto ?? true} alCambiar={(on) => ajustarVariante("foto", on)} />}
              </div>
            </Tarjeta>
          )}
        </div>

        <div className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
          <BarberiaVista valor={barberiaId} alCambiar={setBarberiaId} />
          {s.motor ? <TelefonoWhatsapp nombre={nombreBarberia} cliente={s.frases[0]} mensaje={null} vacio="Responde el motor de citas (saludo, reservar, servicios…)." />
            : <Vista nombre={nombreBarberia} situacion={s.id} variante={v?.id} barberiaId={barberiaId || null} contenido={contenido} cliente={s.soloBoton || s.equipo ? null : s.frases[0] ?? null} />}
        </div>
      </div>

      <DialogoPublicar abierto={publicando} alCerrar={() => setPublicando(false)} />
    </div>
  );
}

function NuevaFrase({ alAgregar }: { alAgregar: (f: string) => void }) {
  const [f, setF] = useState("");
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (f.trim().length >= 2) { alAgregar(f.trim()); setF(""); } }}>
      <div className="flex-1"><Campo etiqueta="Agregar otra forma de decirlo" maxLength={160} value={f} onChange={(e) => setF(e.target.value)} /></div>
      <Boton type="submit" variante="secundario" pequeno>Agregar</Boton>
    </form>
  );
}

function BarberiaVista({ valor, alCambiar }: { valor: string; alCambiar: (id: string) => void }) {
  const barberias = useBarberias();
  return (
    <Selector etiqueta="Ver con los datos de" value={valor} onChange={(e) => alCambiar(e.target.value)}>
      <option value="">Barbería de ejemplo</option>
      {(barberias.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
    </Selector>
  );
}

/** Pide la vista previa al servidor (con los textos aún sin guardar) y la muestra en el teléfono. */
function Vista({ nombre, situacion, variante, barberiaId, contenido, cliente }: {
  nombre: string; situacion: string; variante?: string; barberiaId: string | null; contenido: ContenidoGuion; cliente: string | null;
}) {
  const [vista, setVista] = useState<VistaPrevia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clave = JSON.stringify([situacion, variante, barberiaId, contenido]);
  useEffect(() => {
    let vigente = true;
    const t = setTimeout(() => {
      guionApi.previsualizar({ situacion, variante, barberiaId, contenido })
        .then((r) => { if (vigente) { setVista(r); setError(null); } })
        .catch((e: unknown) => { if (vigente) setError(e instanceof Error ? e.message : "No se pudo armar la vista previa"); });
    }, 350);
    return () => { vigente = false; clearTimeout(t); };
  }, [clave]);
  return (
    <div className="flex flex-col gap-2">
      <TelefonoWhatsapp nombre={nombre} cliente={cliente} mensaje={vista?.mensaje ?? null} vacio={vista ? undefined : "Cargando…"} />
      {error && <p className="text-xs text-peligro">{error}</p>}
      {vista?.vacias.length ? <p className="text-xs text-alerta">Sin dato en esta barbería: {vista.vacias.map((x) => `{${x}}`).join(", ")}. El bot usaría la variante «falta el dato».</p> : null}
      {vista?.accion && <p className="text-xs text-tinta-tenue">Además: {ACCIONES[vista.accion] ?? vista.accion}.</p>}
    </div>
  );
}

const ACCIONES: Record<string, string> = {
  avisar: "deja el pedido en la bandeja del local; el bot sigue respondiendo",
  persona: "pasa la conversación a la bandeja del local y el bot se calla hasta que lo reanuden",
  queja: "pasa a la bandeja y avisa al dueño por WhatsApp con prioridad",
  tarde: "avisa al barbero que el cliente llega tarde",
  silencio: "el bot deja de responder y la conversación queda en la bandeja",
  "guardar-foto": "guarda la foto en la cita para el barbero",
};

function ResultadoDePruebas({ r, alElegir, alCerrar }: { r: ResultadoPruebas; alElegir: (id: string) => void; alCerrar: () => void }) {
  const ok = r.errores.length === 0;
  return (
    <Tarjeta titulo={ok ? `Todo bien: ${r.casos} pruebas pasaron` : `${r.errores.length} problemas en ${r.casos} pruebas`}
      descripcion="Cada frase de ejemplo en tres barberías: completa, sin ficha y con funciones apagadas."
      acciones={<Boton variante="fantasma" pequeno onClick={alCerrar}>Cerrar</Boton>}>
      {ok && !r.avisos.length && <p className="text-sm text-exito">Se puede publicar.</p>}
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
        {r.errores.map((e, i) => (
          <li key={`e${i}`} className="flex gap-2"><Insignia tono="peligro">error</Insignia>
            <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => alElegir(e.situacion)}>
              <strong>{e.situacion}</strong> · {e.barberia}: {e.problema}</button></li>
        ))}
        {r.avisos.map((e, i) => (
          <li key={`a${i}`} className="flex gap-2"><Insignia tono="alerta">aviso</Insignia>
            <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => alElegir(e.situacion)}>
              «{e.frase}» ({e.situacion}): {e.problema}</button></li>
        ))}
      </ul>
    </Tarjeta>
  );
}

function DialogoPublicar({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const [nota, setNota] = useState("");
  const publicar = usePublicarGuion();
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Publicar el guion"
      pie={<>
        <Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton>
        <Boton cargando={publicar.isPending} onClick={() => publicar.mutate(nota.trim() || null, {
          onSuccess: (v) => { avisar(`Versión ${v.version} publicada para todas las barberías`); setNota(""); alCerrar(); }, onError: avisarError,
        })}>Publicar para todas</Boton>
      </>}>
      <p className="mb-3 text-sm text-tinta-suave">Todas las barberías empiezan a responder con estos textos en menos de un minuto. Antes se corren las pruebas.</p>
      <Campo etiqueta="¿Qué cambió? (opcional)" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />
    </Dialogo>
  );
}

/** Aplica los cambios locales sobre lo que mandó el servidor, para que el editor muestre lo que se está escribiendo. */
function mezclar(base: SituacionGuionVista[], c: ContenidoGuion): SituacionGuionVista[] {
  return base.map((s) => {
    const a = c.situaciones[s.id];
    return {
      ...s,
      activa: a?.activa ?? true,
      frasesExtra: a?.frasesExtra ?? [],
      variantes: s.variantes.map((v) => {
        const av = a?.variantes?.[v.id];
        const o = v.original;
        return {
          ...v,
          texto: av?.texto ?? o.texto,
          botones: v.botones.map((b, i) => ({ ...b, titulo: av?.botones?.[i] ?? o.botones[i] ?? b.titulo })),
          ...(v.enlace && { enlace: { ...v.enlace, titulo: av?.enlace ?? o.enlace ?? v.enlace.titulo } }),
          ...(v.pie !== undefined && { pie: av?.pie ?? o.pie ?? "" }),
          editada: !!av && Object.keys(av).length > 0,
        };
      }),
    };
  });
}
