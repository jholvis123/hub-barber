import type { BarberiaAdmin, Ubicacion } from "@bar/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useActualizarBarberia, useFotoEntrada } from "../../core/consultas/barberias";
import { cargarGoogleMaps, CENTRO_INICIAL, mapasDisponibles } from "../../core/utilidades/mapas";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const MB_MAX = 10;
const mismoPunto = (a: Ubicacion | null, b: Ubicacion | null) =>
  a !== null && b !== null ? Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6 : a === b;

/** Quita lo que sobra de la dirección que sugiere Google: el país y el código corto del punto («8M2X+9F»). */
export function limpiarDireccion(texto: string): string {
  return texto.replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3},?\s*/i, "").replace(/,\s*Bolivia$/i, "").trim().slice(0, 160);
}

const opcional = (t: string) => (t.trim() === "" ? null : t.trim());

/**
 * El único lugar donde se cargan la dirección, el punto en el mapa, las referencias y la foto de la entrada.
 * Los usan la página «Cómo llegar» de la web y el bot de WhatsApp.
 */
export function TarjetaUbicacion({ barberia: b }: { barberia: BarberiaAdmin }) {
  const [editando, setEditando] = useState(false);
  return (
    <Tarjeta titulo="Ubicación" descripcion="Tus clientes la ven en «Cómo llegar» de la página de reserva y el bot de WhatsApp la manda cuando preguntan dónde están.">
      <div className="flex flex-col gap-6">
        {editando ? (
          <EditorUbicacion barberia={b} alTerminar={() => setEditando(false)} />
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-papel p-4">
            <dl className="min-w-0 flex-1 text-sm">
              <dt className="sr-only">Dirección</dt>
              <dd className="font-semibold">{b.direccion ?? "Sin dirección"}</dd>
              {b.referencias && <><dt className="sr-only">Referencias</dt><dd className="mt-1 text-tinta-suave">{b.referencias}</dd></>}
              <dt className="sr-only">Mapa</dt>
              <dd className="mt-1 text-xs text-tinta-tenue">{b.ubicacion ? "Punto marcado en el mapa" : "Sin punto en el mapa: el bot no puede mandar la ruta"}</dd>
            </dl>
            <Boton variante="secundario" onClick={() => setEditando(true)}>
              {b.ubicacion || b.direccion ? "Editar ubicación" : "Agregar ubicación"}
            </Boton>
          </div>
        )}
        <FotoEntrada barberia={b} />
      </div>
    </Tarjeta>
  );
}

function EditorUbicacion({ barberia: b, alTerminar }: { barberia: BarberiaAdmin; alTerminar: () => void }) {
  const actualizar = useActualizarBarberia(b.id);
  const nodo = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const [mapa, setMapa] = useState<google.maps.Map | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [punto, setPunto] = useState<Ubicacion | null>(b.ubicacion);
  const [busqueda, setBusqueda] = useState(b.direccion ?? "");
  const [buscando, setBuscando] = useState(false);
  const [moviendo, setMoviendo] = useState(false);
  const [direccion, setDireccion] = useState(b.direccion ?? "");
  const [sugiriendo, setSugiriendo] = useState(false);
  const [referencias, setReferencias] = useState(b.referencias ?? "");
  // Si el dueño escribió la dirección a mano, el pin ya no la reemplaza.
  const direccionAMano = useRef(false);

  useEffect(() => {
    titulo.current?.focus();
    if (!mapasDisponibles) return;
    let vivo = true;
    cargarGoogleMaps().then(
      () => {
        if (!vivo || !nodo.current) return;
        const m = new google.maps.Map(nodo.current, {
          center: b.ubicacion ?? CENTRO_INICIAL,
          zoom: b.ubicacion ? 18 : 14,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        const geocoder = new google.maps.Geocoder();
        m.addListener("dragstart", () => setMoviendo(true));
        m.addListener("idle", () => {
          setMoviendo(false);
          const c = m.getCenter();
          if (!c) return;
          const nuevo = { lat: c.lat(), lng: c.lng() };
          setPunto(nuevo);
          // Al mover el pin, Google sugiere la dirección de ese punto (calle y número).
          if (direccionAMano.current || mismoPunto(nuevo, b.ubicacion)) return;
          setSugiriendo(true);
          geocoder
            .geocode({ location: nuevo })
            .then(({ results }) => {
              const r = results.find((x) => x.types.includes("street_address") || x.types.includes("premise")) ?? results[0];
              if (vivo && r && !direccionAMano.current) setDireccion(limpiarDireccion(r.formatted_address));
            })
            .catch(() => undefined)
            .finally(() => vivo && setSugiriendo(false));
        });
        setMapa(m);
      },
      (e: Error) => vivo && setError(e.message),
    );
    return () => {
      vivo = false;
    };
    // El mapa se crea una vez; después manda lo que el dueño mueva.
  }, []);

  const buscar = (e: FormEvent) => {
    e.preventDefault();
    if (!mapa || busqueda.trim() === "") return;
    setBuscando(true);
    new google.maps.Geocoder()
      .geocode({ address: busqueda, region: "bo", bounds: mapa.getBounds() ?? undefined })
      .then(({ results }) => {
        const lugar = results[0]?.geometry.location;
        if (!lugar) return avisar("No encontramos esa dirección", "error");
        mapa.panTo(lugar);
        mapa.setZoom(18);
      })
      .catch(() => avisar("No encontramos esa dirección", "error"))
      .finally(() => setBuscando(false));
  };

  const aquiEstoy = () => {
    if (!mapa || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        mapa.panTo({ lat: p.coords.latitude, lng: p.coords.longitude });
        mapa.setZoom(19);
      },
      () => avisar("No pudimos obtener tu ubicación", "error"),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const cambiado = !mismoPunto(punto, b.ubicacion) || opcional(direccion) !== b.direccion || opcional(referencias) !== b.referencias;

  const guardar = (e: FormEvent) => {
    e.preventDefault();
    actualizar.mutate(
      { ubicacion: mapasDisponibles ? punto : b.ubicacion, direccion: opcional(direccion), referencias: opcional(referencias) },
      { onSuccess: () => { avisar("Ubicación guardada"); alTerminar(); }, onError: avisarError },
    );
  };

  const quitarPunto = () =>
    actualizar.mutate({ ubicacion: null }, { onSuccess: () => { avisar("Punto del mapa quitado"); alTerminar(); }, onError: avisarError });

  return (
    <div className="flex flex-col gap-3">
      <h3 ref={titulo} tabIndex={-1} className="text-sm font-semibold">Ubicación en el mapa</h3>
      {mapasDisponibles ? (
        <>
          <form onSubmit={buscar} className="flex gap-2">
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Busca tu calle o un lugar cercano"
              aria-label="Buscar dirección"
              className="min-w-0 flex-1 rounded-lg border border-linea bg-white px-3 py-2 text-sm outline-none focus:border-acento"
            />
            <Boton type="submit" variante="secundario" cargando={buscando} disabled={!mapa}>
              Buscar
            </Boton>
          </form>
          <div className="relative h-72 overflow-hidden rounded-lg border border-linea bg-papel sm:h-80">
            <div ref={nodo} className="absolute inset-0" />
            {!mapa && !error && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-tinta-suave">Cargando mapa…</p>}
            {error && <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-tinta-tenue">{error}</p>}
            {mapa && (
              // El pin queda fijo en el centro: se mueve el mapa debajo, como en las apps de transporte.
              <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full">
                <svg width="40" height="50" viewBox="0 0 62 76" aria-hidden="true" className={`transition-transform duration-200 ${moviendo ? "-translate-y-2" : ""}`}>
                  <path d="M31 74C31 74 4 46 4 28a27 27 0 0154 0c0 18-27 46-27 46z" fill="#0347A0" stroke="#fff" strokeWidth="3" />
                  <circle cx="31" cy="28" r="10" fill="#fff" />
                </svg>
                <span className="mx-auto block h-1.5 w-3 rounded-full bg-black/30" />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-xs text-tinta-tenue">Mueve el mapa hasta que el pin quede justo en tu puerta. Si estás en la barbería, usa tu ubicación actual.</p>
            <Boton variante="secundario" onClick={aquiEstoy} disabled={!mapa}>
              Estoy en la barbería
            </Boton>
          </div>
        </>
      ) : (
        <p className="text-sm text-tinta-tenue">El mapa no está configurado en este panel: puedes cargar la dirección y las referencias.</p>
      )}
      <form onSubmit={guardar} className="flex flex-col gap-3">
        <Campo
          etiqueta="Dirección"
          maxLength={160}
          value={direccion}
          onChange={(e) => {
            direccionAMano.current = true;
            setDireccion(e.target.value);
          }}
          placeholder="Av. Heroínas 123, Cochabamba"
          ayuda={sugiriendo ? "Buscando la dirección del pin…" : mapasDisponibles ? "Se completa sola al mover el pin; corrígela si hace falta." : undefined}
        />
        <AreaTexto
          etiqueta="Referencias para llegar"
          maxLength={300}
          rows={2}
          value={referencias}
          onChange={(e) => setReferencias(e.target.value)}
          placeholder="Frente a la Plaza Colón, segundo piso, puerta negra"
          ayuda="Opcional. Las ve el cliente en «Cómo llegar» y el bot las manda por WhatsApp."
        />
        <div className="flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">
          <Boton type="submit" cargando={actualizar.isPending} disabled={!cambiado || (mapasDisponibles && !punto)}>
            Guardar ubicación
          </Boton>
          <Boton variante="fantasma" onClick={alTerminar} disabled={actualizar.isPending}>
            Cancelar
          </Boton>
          {b.ubicacion && mapasDisponibles && (
            <Boton variante="fantasma" onClick={quitarPunto} disabled={actualizar.isPending} className="sm:ml-auto">
              Quitar punto del mapa
            </Boton>
          )}
        </div>
      </form>
    </div>
  );
}

function FotoEntrada({ barberia: b }: { barberia: BarberiaAdmin }) {
  const { subir, quitar } = useFotoEntrada(b.id);
  const entrada = useRef<HTMLInputElement>(null);
  const ocupado = subir.isPending || quitar.isPending;

  const elegir = (archivo: File | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith("image/")) return avisar("Elige una imagen (JPG, PNG o WebP)", "error");
    if (archivo.size > MB_MAX * 1024 * 1024) return avisar(`La imagen pesa más de ${MB_MAX} MB`, "error");
    subir.mutate(archivo, { onSuccess: () => avisar("Foto de la entrada actualizada"), onError: avisarError });
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
      <div className="relative aspect-[4/3] w-full max-w-60 shrink-0 self-start sm:w-36 overflow-hidden rounded-lg border border-linea bg-papel">
        {b.fotoEntradaUrl ? (
          <img src={b.fotoEntradaUrl} alt="Entrada de la barbería" loading="lazy" decoding="async"
            className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-xs text-tinta-tenue">Sin foto</span>
        )}
        {ocupado && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <span className="size-5 animate-spin rounded-full border-2 border-acento border-r-transparent" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-sm font-semibold">Foto de la entrada</p>
        <p className="text-xs text-tinta-tenue">Una foto de tu puerta o fachada, para que el cliente la reconozca al llegar.</p>
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            elegir(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="mt-auto flex gap-2">
          <Boton pequeno variante="secundario" onClick={() => entrada.current?.click()} disabled={ocupado}>
            {b.fotoEntradaUrl ? "Cambiar" : "Subir"}
          </Boton>
          {b.fotoEntradaUrl && (
            <Boton pequeno variante="fantasma" onClick={() => quitar.mutate(undefined, { onSuccess: () => avisar("Foto quitada"), onError: avisarError })} disabled={ocupado}>
              Quitar
            </Boton>
          )}
        </div>
      </div>
    </div>
  );
}
