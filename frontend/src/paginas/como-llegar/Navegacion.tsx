import type { BarberiaPublica, EstadoLlegada, Ubicacion } from "@bar/shared";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { avisarLlegada } from "../../core/api/barberias";
import { useAlmacenReserva } from "../../core/reserva/almacen-reserva";
import { hora12 } from "../../core/utilidades/fechas";
import { useMovimientoReducido } from "../../motion/hooks/use-movimiento-reducido";
import { distancia, rumbo as rumboEntre, textoDistancia, textoDuracion, ubicarEnRuta, type Punto } from "./geo";
import { CLAVE_MAPAS, cargarGoogleMaps, ESTILO_OSCURO, ID_MAPA } from "./google-maps";
import { usePantallaEncendida, useUbicacion, useVoz } from "./hooks";
import { MarcadorHtml } from "./MarcadorHtml";
import { calcularRuta, pasoActual, type ModoViaje, type Ruta } from "./rutas";
import { BandaCerca, BandaIndicacion, BotonGps, IconoModo, PantallaLlegada } from "./piezas";

type Etapa = "inicio" | "ruta" | "guiando" | "llegaste";
type EstadoAviso = "listo" | "enviando" | "enviado" | "error";

/** A esta distancia de la puerta se avisa "ya casi llegas" y se da por llegado. */
const METROS_CERCA = 150;
const METROS_LLEGADA = 35;
/** Si el cliente se aleja de la ruta más que esto, se recalcula. */
const METROS_DESVIO = 50;

const MODOS: { id: ModoViaje; nombre: string; texto: string }[] = [
  { id: "WALK", nombre: "A pie", texto: "a pie" },
  { id: "DRIVE", nombre: "Auto", texto: "en auto" },
  { id: "TWO_WHEELER", nombre: "Moto", texto: "en moto" },
];

export function Navegacion({ barberia, destino }: { barberia: BarberiaPublica; destino: Ubicacion }) {
  const navegar = useNavigate();
  const reducido = useMovimientoReducido();
  const reserva = useAlmacenReserva((s) => (s.reserva?.tokenGestion ? s.reserva : null));
  const marca = barberia.tema.marca.colorPrimario ?? "#0347A0";
  const sigla = (barberia.tema.marca.logoTexto ?? barberia.nombre).replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase();

  const nodoMapa = useRef<HTMLDivElement>(null);
  const [mapa, setMapa] = useState<google.maps.Map | null>(null);
  const [errorMapa, setErrorMapa] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("inicio");
  const [modo, setModo] = useState<ModoViaje>("DRIVE");
  const [rutas, setRutas] = useState<Partial<Record<ModoViaje, Ruta>>>({});
  const [calculando, setCalculando] = useState(false);
  const [errorRuta, setErrorRuta] = useState<string | null>(null);
  const [voz, setVoz] = useState(true);
  const [siguiendo, setSiguiendo] = useState(true);
  const [avisos, setAvisos] = useState<Record<EstadoLlegada, EstadoAviso>>({ en_camino: "listo", llego: "listo" });
  const ubicacion = useUbicacion();
  const { decir } = useVoz(voz);
  usePantallaEncendida(etapa === "guiando");

  const ruta = rutas[modo] ?? null;
  const posicion = ubicacion.posicion;

  // 1. El mapa, centrado en la barbería.
  useEffect(() => {
    let vivo = true;
    cargarGoogleMaps().then(
      () => {
        if (!vivo || !nodoMapa.current) return;
        setMapa(
          new google.maps.Map(nodoMapa.current, {
            center: destino,
            zoom: 16,
            disableDefaultUI: true,
            clickableIcons: false,
            gestureHandling: "greedy",
            backgroundColor: "#0B0C10",
            ...(ID_MAPA ? { mapId: ID_MAPA, colorScheme: "DARK" } : { styles: ESTILO_OSCURO }),
          }),
        );
      },
      (e: Error) => vivo && setErrorMapa(e.message),
    );
    return () => {
      vivo = false;
    };
  }, [destino]);

  // Si el cliente mueve el mapa con el dedo, deja de seguirlo hasta que toque "centrar".
  useEffect(() => {
    if (!mapa) return;
    const escucha = mapa.addListener("dragstart", () => setSiguiendo(false));
    return () => escucha.remove();
  }, [mapa]);

  // 2. La ruta del modo elegido, en cuanto hay posición.
  const [recalcular, setRecalcular] = useState(0);
  const atendido = useRef(0);
  useEffect(() => {
    if (etapa === "inicio" || etapa === "llegaste" || !posicion) return;
    const forzar = recalcular !== atendido.current;
    if (rutas[modo] && !forzar) return;
    atendido.current = recalcular;
    const control = new AbortController();
    setCalculando(true);
    setErrorRuta(null);
    calcularRuta(CLAVE_MAPAS, posicion, destino, modo, control.signal)
      .then((r) => setRutas((rs) => ({ ...rs, [modo]: r })))
      .catch((e: Error) => !control.signal.aborted && setErrorRuta(e.message))
      .finally(() => !control.signal.aborted && setCalculando(false));
    return () => control.abort();
    // La posición se lee al pedir la ruta; moverse no recalcula (eso lo decide el desvío).
  }, [etapa, modo, posicion === null, recalcular, destino]);

  // 3. Dibujo de la ruta: halo, trazo y brillo que avanza (en auto y moto).
  useEffect(() => {
    if (!mapa || !ruta || etapa === "inicio" || etapa === "llegaste") return;
    const apie = ruta.modo === "WALK";
    const halo = new google.maps.Polyline({ map: mapa, strokeColor: marca, strokeOpacity: 0.25, strokeWeight: 16, zIndex: 1 });
    const trazo = new google.maps.Polyline({
      map: mapa,
      strokeColor: "#4F8CF0",
      strokeOpacity: apie ? 0 : 1,
      strokeWeight: 6,
      zIndex: 2,
      icons: apie ? [{ icon: { path: google.maps.SymbolPath.CIRCLE, scale: 3.4, fillColor: "#8FB6FF", fillOpacity: 1, strokeWeight: 0 }, offset: "0", repeat: "14px" }] : [],
    });
    const brillo = apie
      ? null
      : new google.maps.Polyline({
          map: mapa,
          strokeOpacity: 0,
          zIndex: 3,
          icons: [{ icon: { path: "M 0,-1 0,1", strokeColor: "#DCE7FF", strokeOpacity: 0.9, scale: 2 }, offset: "0", repeat: "18px" }],
        });
    const puntos = ruta.puntos;
    let cuadro = 0;
    const inicio = performance.now();
    let completa = false;
    let ultimoBrillo = 0;
    const animar = (t: number) => {
      if (!completa) {
        // La ruta se dibuja desde el cliente hasta la barbería en algo más de un segundo.
        const avance = reducido ? 1 : Math.min(1, (t - inicio) / 1100);
        const visibles = avance >= 1 ? puntos : puntos.slice(0, Math.max(2, Math.ceil(puntos.length * (1 - (1 - avance) ** 3))));
        halo.setPath(visibles);
        trazo.setPath(visibles);
        if (avance >= 1) {
          completa = true;
          brillo?.setPath(puntos);
        }
      }
      // El brillo avanza a unos 20 cuadros por segundo: suficiente a la vista y liviano para el celular.
      if (brillo && completa && !reducido && t - ultimoBrillo > 50) {
        ultimoBrillo = t;
        const iconos = brillo.get("icons") as google.maps.IconSequence[];
        iconos[0]!.offset = `${((t / 40) % 18).toFixed(1)}px`;
        brillo.set("icons", iconos);
      }
      if (!completa || (brillo && !reducido)) cuadro = requestAnimationFrame(animar);
    };
    halo.setPath(puntos.slice(0, 2));
    trazo.setPath(puntos.slice(0, 2));
    cuadro = requestAnimationFrame(animar);
    return () => {
      cancelAnimationFrame(cuadro);
      [halo, trazo, brillo].forEach((l) => l?.setMap(null));
    };
  }, [mapa, ruta, etapa === "inicio" || etapa === "llegaste", marca, reducido]);

  // 4. Avance sobre la ruta.
  const progreso = useMemo(() => (ruta && posicion ? ubicarEnRuta(ruta.puntos, posicion) : null), [ruta, posicion]);
  const metrosAlDestino = posicion ? distancia(posicion, destino) : null;
  const cerca = etapa === "guiando" && metrosAlDestino !== null && metrosAlDestino < METROS_CERCA;
  const indicePaso = ruta && progreso ? pasoActual(ruta, progreso.tramo) : 0;
  const restante = progreso && ruta ? Math.min(ruta.distancia, progreso.restante) : (ruta?.distancia ?? 0);
  const segundosRestantes = ruta && ruta.distancia > 0 ? (ruta.duracion * restante) / ruta.distancia : (ruta?.duracion ?? 0);
  const avance = ruta && ruta.distancia > 0 ? 1 - restante / ruta.distancia : 0;

  // Hacia dónde mira la flecha: el rumbo del GPS o, si no lo da, el de la ruta.
  const anterior = useRef<Punto | null>(null);
  const [rumboFlecha, setRumboFlecha] = useState(0);
  useEffect(() => {
    if (!posicion) return;
    if (ubicacion.rumbo !== null) setRumboFlecha(ubicacion.rumbo);
    else if (anterior.current && distancia(anterior.current, posicion) > 3) setRumboFlecha(rumboEntre(anterior.current, posicion));
    else if (ruta && progreso) setRumboFlecha(rumboEntre(progreso.punto, ruta.puntos[Math.min(progreso.tramo + 1, ruta.puntos.length - 1)]!));
    anterior.current = posicion;
  }, [posicion, ubicacion.rumbo, ruta, progreso]);

  // Desvío: recalcula como mucho cada 8 s.
  const ultimoRecalculo = useRef(0);
  useEffect(() => {
    if (etapa !== "guiando" || !progreso || calculando) return;
    if (progreso.desvio > METROS_DESVIO && Date.now() - ultimoRecalculo.current > 8_000) {
      ultimoRecalculo.current = Date.now();
      decir("Recalculando la ruta");
      setRecalcular((n) => n + 1);
    }
  }, [etapa, progreso, calculando, decir]);

  // Llegada.
  useEffect(() => {
    if (etapa === "guiando" && metrosAlDestino !== null && metrosAlDestino < METROS_LLEGADA) {
      setEtapa("llegaste");
      navigator.vibrate?.([80, 60, 160]);
      decir(`Llegaste a ${barberia.nombre}`);
    }
  }, [etapa, metrosAlDestino, decir, barberia.nombre]);

  // Indicaciones por voz al cambiar de paso, y una sola vez al estar cerca.
  const siguiente = ruta?.pasos[indicePaso + 1] ?? null;
  const metrosAlGiro = ruta && posicion && ruta.pasos[indicePaso] ? distancia(posicion, ruta.pasos[indicePaso].fin) : null;
  useEffect(() => {
    if (etapa === "guiando" && !cerca && ruta) {
      const texto = siguiente ? [siguiente.instruccion, siguiente.detalle].filter(Boolean).join(". ") : `Sigue hasta ${barberia.nombre}`;
      decir(metrosAlGiro ? `En ${textoDistancia(metrosAlGiro)}, ${texto}` : texto);
    }
  }, [etapa, indicePaso, ruta]);
  useEffect(() => {
    if (cerca) decir(`${barberia.nombre} está a pocos metros`);
  }, [cerca, decir, barberia.nombre]);

  // 5. Cámara.
  useEffect(() => {
    if (!mapa) return;
    if (etapa === "inicio" || etapa === "llegaste") {
      mapa.panTo(destino);
      mapa.setZoom(etapa === "llegaste" ? 18 : 16);
      if (ID_MAPA) mapa.setTilt(0);
    } else if (etapa === "ruta" && ruta && posicion) {
      const limites = new google.maps.LatLngBounds();
      ruta.puntos.forEach((p) => limites.extend(p));
      limites.extend(posicion);
      mapa.fitBounds(limites, { top: 90, right: 76, bottom: 330, left: 40 });
      if (ID_MAPA) mapa.setTilt(0);
    }
  }, [mapa, etapa, ruta]);
  useEffect(() => {
    if (!mapa || etapa !== "guiando" || !posicion || !siguiendo) return;
    mapa.panTo(posicion);
    if ((mapa.getZoom() ?? 0) < 17) mapa.setZoom(18);
    if (ID_MAPA) {
      mapa.setTilt(55);
      mapa.setHeading(rumboFlecha);
    }
  }, [mapa, etapa, posicion, siguiendo, rumboFlecha]);

  const centrar = () => {
    setSiguiendo(true);
    if (!mapa) return;
    if (etapa === "guiando" && posicion) mapa.panTo(posicion);
    else if (etapa === "ruta" && ruta && posicion) {
      const limites = new google.maps.LatLngBounds();
      ruta.puntos.forEach((p) => limites.extend(p));
      limites.extend(posicion);
      mapa.fitBounds(limites, { top: 90, right: 76, bottom: 330, left: 40 });
    } else if (etapa === "inicio") {
      setVerme(true);
      if (ubicacion.estado !== "activa" && ubicacion.estado !== "buscando") ubicacion.iniciar();
    } else mapa.panTo(destino);
  };

  // En el inicio, el botón GPS muestra al cliente y a la barbería en el mismo mapa.
  const [verme, setVerme] = useState(false);
  useEffect(() => {
    if (!mapa || etapa !== "inicio" || !verme || !posicion) return;
    const limites = new google.maps.LatLngBounds();
    limites.extend(posicion);
    limites.extend(destino);
    mapa.fitBounds(limites, { top: 110, right: 76, bottom: 380, left: 40 });
  }, [mapa, etapa, verme, posicion, destino]);

  const verRuta = () => {
    ubicacion.iniciar();
    setEtapa("ruta");
  };
  const iniciarGuia = () => {
    setSiguiendo(true);
    setEtapa("guiando");
  };
  const avisar = (estado: EstadoLlegada) => {
    if (!reserva?.tokenGestion || avisos[estado] === "enviando" || avisos[estado] === "enviado") return;
    setAvisos((a) => ({ ...a, [estado]: "enviando" }));
    avisarLlegada(barberia.slug, reserva.id, reserva.tokenGestion, estado).then(
      () => setAvisos((a) => ({ ...a, [estado]: "enviado", ...(estado === "llego" ? { en_camino: "enviado" as const } : {}) })),
      () => setAvisos((a) => ({ ...a, [estado]: "error" })),
    );
  };
  const volver = () => (window.history.state?.idx > 0 ? navegar(-1) : navegar(`/${barberia.slug}`));

  const indiceModo = MODOS.findIndex((m) => m.id === modo);
  const textoModo = MODOS[indiceModo]?.texto ?? "";
  const llegadaEstimada = new Date(Date.now() + segundosRestantes * 1000).toLocaleTimeString("es-BO", { hour: "numeric", minute: "2-digit" });
  const estilo = { "--marca": marca } as CSSProperties;
  const conBarraSuperior = etapa === "inicio" || etapa === "ruta";

  return (
    // Por ahora solo diseño móvil: en pantallas grandes se ve como un celular centrado.
    <div className="fixed inset-0 grid place-items-center bg-[#050507]">
      <main className="relative h-full w-full max-w-[440px] overflow-hidden bg-[#0B0C10] font-[Inter_Variable,system-ui,sans-serif] text-[#F4F1EE] sm:h-[min(100dvh-48px,900px)] sm:rounded-[36px] sm:border sm:border-[#2B2D36] sm:shadow-[0_30px_80px_rgba(0,0,0,0.7)]" style={estilo}>
        <div ref={nodoMapa} className="absolute inset-0" aria-label={`Mapa con la ubicación de ${barberia.nombre}`} role="region" />

        {errorMapa && (
          <div className="absolute inset-0 grid place-items-center px-8 text-center">
            <div>
              <p className="text-white/80">{errorMapa}</p>
              {barberia.direccion && <p className="mt-2 text-sm text-white/60">{barberia.direccion}</p>}
              {barberia.referencias && <p className="mt-1 text-sm text-white/50">{barberia.referencias}</p>}
            </div>
          </div>
        )}

        {mapa && (
          <MarcadorHtml mapa={mapa} posicion={destino} zIndex={3}>
            <div className="relative">
              <span className="llegar-radar absolute top-0 left-0 size-12 rounded-full border-2" style={{ borderColor: marca, transform: "translate(-50%, -50%)", opacity: 0.25 }} />
              <span className="llegar-radar llegar-radar-2 absolute top-0 left-0 size-12 rounded-full border-2" style={{ borderColor: marca, transform: "translate(-50%, -50%)", opacity: 0.25 }} />
              <div className="llegar-caer absolute bottom-0 left-0 -translate-x-1/2">
                <svg width="56" height="68" viewBox="0 0 62 76" aria-hidden="true" className="block drop-shadow-[0_8px_14px_rgba(0,0,0,0.6)]">
                  <path d="M31 74C31 74 4 46 4 28a27 27 0 0154 0c0 18-27 46-27 46z" fill={marca} stroke="#fff" strokeWidth="3" />
                  <circle cx="31" cy="28" r="18" fill="#0B0C10" />
                </svg>
                <span className="absolute inset-x-0 top-[12px] text-center font-[Anton,Impact,sans-serif] text-[16px] text-white">{sigla}</span>
              </div>
              <span className="llegar-flotar absolute bottom-[78px] left-0 rounded-full border border-[#2B2D36] bg-[#0B0C10]/90 px-3 py-1 text-xs font-bold tracking-wider whitespace-nowrap uppercase" style={{ transform: "translate(-50%, 0)" }}>
                {barberia.nombre}
              </span>
            </div>
          </MarcadorHtml>
        )}

        {mapa && posicion && (etapa !== "inicio" || verme) && (
          <MarcadorHtml mapa={mapa} posicion={posicion} zIndex={2}>
            {etapa === "guiando" ? (
              <div className="relative">
                <span className="absolute top-0 left-0 size-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7DE2A6]/25" />
                <svg width="34" height="34" viewBox="0 0 30 30" aria-hidden="true" className="absolute top-0 left-0" style={{ transform: `translate(-50%, -50%) rotate(${ID_MAPA ? 0 : rumboFlecha}deg)` }}>
                  <path d="M15 3l10 23-10-6-10 6z" fill="#7DE2A6" stroke="#0B0C10" strokeWidth="2.5" strokeLinejoin="round" />
                </svg>
              </div>
            ) : (
              <div className="relative">
                <span className="llegar-pulso absolute top-0 left-0 size-9 rounded-full bg-[#7DE2A6]/40" style={{ transform: "translate(-50%, -50%)", opacity: 0.3 }} />
                <span className="absolute top-0 left-0 size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#0B0C10] bg-[#7DE2A6]" />
                <span className="absolute top-[-12px] left-[16px] rounded-full bg-[#7DE2A6] px-2 py-0.5 text-[11px] font-bold text-[#0E1A12]">Tú</span>
              </div>
            )}
          </MarcadorHtml>
        )}

        {conBarraSuperior && (
          <div className="absolute inset-x-4 top-4 flex items-center gap-2.5">
            <button type="button" onClick={volver} aria-label="Volver" className="grid size-12 shrink-0 place-items-center rounded-full border border-[#2B2D36] bg-[#0B0C10]/85 backdrop-blur-md">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <div className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#2B2D36] bg-[#0B0C10]/85 px-4 backdrop-blur-md">
              <span className="size-2 shrink-0 rounded-full bg-[#7DE2A6]" />
              <span className="truncate text-[15px] font-semibold">Cómo llegar a {barberia.nombre}</span>
            </div>
          </div>
        )}

        {etapa === "guiando" && !cerca && ruta && (
          <BandaIndicacion
            maniobra={siguiente?.maniobra ?? "DESTINATION"}
            instruccion={siguiente?.instruccion ?? `Sigue hasta ${barberia.nombre}`}
            detalle={siguiente?.detalle ?? null}
            metros={metrosAlGiro}
            marca={marca}
          />
        )}
        {cerca && <BandaCerca nombre={barberia.nombre} metros={metrosAlDestino ?? 0} fotoEntradaUrl={barberia.fotoEntradaUrl} />}

        {etapa !== "llegaste" && (
          <div className="absolute top-[38%] right-4 flex flex-col gap-2.5">
            {etapa !== "inicio" && (
              <button type="button" onClick={() => setVoz((v) => !v)} aria-pressed={voz} aria-label={voz ? "Silenciar indicaciones de voz" : "Activar indicaciones de voz"} className="grid size-12 place-items-center rounded-full border border-[#2B2D36] bg-[#0B0C10]/85 backdrop-blur-md">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={voz ? "#F4F1EE" : "#8E8882"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9v6h4l5 4V5L8 9z" />
                  <path d={voz ? "M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11" : "M16 9l5 6M21 9l-5 6"} />
                </svg>
              </button>
            )}
            <BotonGps
              onClick={centrar}
              activo={etapa === "inicio" ? verme && ubicacion.estado === "activa" : !siguiendo}
              buscando={ubicacion.estado === "buscando"}
              etiqueta={etapa === "inicio" ? "Ver dónde estoy" : "Centrar el mapa en mi ubicación"}
            />
          </div>
        )}

        {etapa !== "llegaste" && (
          <section className="absolute inset-x-0 bottom-0 rounded-t-[28px] border-t border-[#2B2D36] bg-[#0E0101]/90 px-5 pt-3 pb-[max(26px,env(safe-area-inset-bottom))] shadow-[0_-20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            <div className="mx-auto mb-3.5 h-[5px] w-11 rounded-full bg-[#3A3A42]" />

            {etapa === "inicio" && (
              <div className="llegar-subir flex flex-col gap-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="grid size-[54px] shrink-0 place-items-center rounded-2xl font-[Anton,Impact,sans-serif] text-xl" style={{ background: marca }}>{sigla}</div>
                  <div className="min-w-0">
                    <h1 className="font-[Anton,Impact,sans-serif] text-[28px] leading-none uppercase">{barberia.nombre}</h1>
                    {barberia.direccion && <p className="mt-1 text-sm text-[#B3ADA7]">{barberia.direccion}</p>}
                    {barberia.referencias && <p className="mt-0.5 text-[13px] text-[#8E8882]">{barberia.referencias}</p>}
                  </div>
                </div>
                {barberia.fotoEntradaUrl && (
                  <div className="flex items-center gap-3 rounded-2xl border border-[#26262C] bg-[#17171B] p-2">
                    <img src={barberia.fotoEntradaUrl} alt={`Entrada de ${barberia.nombre}`} className="h-[78px] w-[104px] shrink-0 rounded-xl object-cover" />
                    <p className="text-sm leading-snug text-[#D6D0CA]">Así se ve la entrada. Te la mostramos otra vez cuando estés cerca.</p>
                  </div>
                )}
                <button type="button" onClick={verRuta} disabled={!mapa} className="llegar-brillo flex h-14 items-center justify-center gap-2.5 rounded-2xl text-base font-bold text-white disabled:opacity-60" style={{ background: marca }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></svg>
                  Ver mi ruta
                </button>
                <p className="text-center text-xs text-[#8E8882]">
                  {ubicacion.estado === "denegada"
                    ? "No tenemos permiso para ver tu ubicación. Actívalo en tu navegador."
                    : ubicacion.estado === "no-disponible"
                      ? "No pudimos encontrar tu ubicación."
                      : "Tu navegador te pedirá permiso para usar tu ubicación."}
                </p>
              </div>
            )}

            {etapa === "ruta" && (
              <div className="llegar-subir flex flex-col gap-4">
                <div className="relative grid grid-cols-3 rounded-2xl border border-[#26262C] bg-[#17171B] p-1" role="group" aria-label="Cómo vas a ir">
                  <span className="llegar-indicador absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-xl bg-[#F4F1EE]" style={{ transform: `translateX(${indiceModo * 100}%)` }} />
                  {MODOS.map((m) => (
                    <button key={m.id} type="button" onClick={() => setModo(m.id)} aria-pressed={m.id === modo} className={`relative flex h-11 items-center justify-center gap-1.5 text-sm font-bold ${m.id === modo ? "text-[#0E0101]" : "text-[#C9C3BD]"}`}>
                      <IconoModo modo={m.id} /> {m.nombre}
                    </button>
                  ))}
                </div>
                <EstadoRuta
                  ubicacion={ubicacion.estado}
                  calculando={calculando}
                  error={errorRuta}
                  reintentar={() => (ubicacion.estado === "activa" ? setRecalcular((n) => n + 1) : ubicacion.iniciar())}
                >
                  {ruta && (
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="font-[Anton,Impact,sans-serif] text-[52px] leading-[0.95] uppercase">{textoDuracion(ruta.duracion)}</p>
                        <p className="mt-1.5 text-sm text-[#B3ADA7]">{textoDistancia(ruta.distancia)} {textoModo} · llegas a las {llegadaEstimada}</p>
                      </div>
                    </div>
                  )}
                </EstadoRuta>
                <button type="button" onClick={iniciarGuia} disabled={!ruta || calculando} className="llegar-brillo h-[58px] rounded-2xl text-[17px] font-extrabold tracking-wide text-white disabled:opacity-50" style={{ background: marca }}>
                  Iniciar ruta
                </button>
              </div>
            )}

            {etapa === "guiando" && (
              <div className="llegar-subir flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-[Anton,Impact,sans-serif] text-[40px] leading-none uppercase">{textoDuracion(segundosRestantes)}</p>
                    <p className="mt-1 text-sm text-[#B3ADA7]">{textoDistancia(restante)} · llegada {llegadaEstimada}</p>
                  </div>
                  <button type="button" onClick={() => setEtapa("ruta")} className="h-11 rounded-full border border-[#3A3A42] px-5 text-sm font-semibold">Salir</button>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#26262C]">
                  <div className="h-full rounded-full bg-[#7DE2A6] transition-[width] duration-700" style={{ width: `${Math.round(avance * 100)}%` }} />
                </div>
                {cerca ? (
                  <button type="button" onClick={() => setEtapa("llegaste")} className="h-[52px] rounded-2xl text-[15px] font-bold text-white" style={{ background: marca }}>Ya estoy aquí</button>
                ) : (
                  reserva && <BotonAviso estado={avisos.en_camino} onClick={() => avisar("en_camino")} texto="Avisar que voy en camino" hecho="Aviso enviado a la barbería ✓" />
                )}
              </div>
            )}
          </section>
        )}

        {etapa === "llegaste" && (
          <PantallaLlegada
            nombre={barberia.nombre}
            marca={marca}
            fotoEntradaUrl={barberia.fotoEntradaUrl}
            cita={reserva ? `Tu cita es a las ${hora12(reserva.hora)} con ${reserva.barbero.nombre}.` : null}
            aviso={reserva ? <BotonAviso estado={avisos.llego} onClick={() => avisar("llego")} texto="Avisar que ya llegué" hecho="Tu barbero ya sabe que llegaste ✓" relleno={marca} /> : null}
            listo={volver}
          />
        )}
      </main>
    </div>
  );
}

function EstadoRuta({ ubicacion, calculando, error, reintentar, children }: { ubicacion: string; calculando: boolean; error: string | null; reintentar(): void; children: ReactNode }) {
  if (ubicacion === "denegada" || ubicacion === "no-disponible") {
    return (
      <div className="rounded-2xl border border-[#26262C] bg-[#17171B] p-4 text-sm leading-relaxed text-[#D6D0CA]">
        {ubicacion === "denegada"
          ? "No tenemos permiso para ver tu ubicación. Actívalo en los ajustes del navegador para este sitio y vuelve a intentar."
          : "No pudimos obtener tu ubicación. Revisa que el GPS esté encendido."}
        <button type="button" onClick={reintentar} className="mt-3 block font-semibold text-[#8FB6FF]">Intentar de nuevo</button>
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-2xl border border-[#26262C] bg-[#17171B] p-4 text-sm text-[#D6D0CA]">
        {error}
        <button type="button" onClick={reintentar} className="mt-3 block font-semibold text-[#8FB6FF]">Intentar de nuevo</button>
      </div>
    );
  }
  if (calculando || ubicacion === "buscando" || !children) {
    return (
      <div className="flex h-[84px] items-center gap-3 text-sm text-[#B3ADA7]" role="status">
        <span className="size-5 animate-spin rounded-full border-2 border-[#3A3A42] border-t-[#7DE2A6]" />
        {ubicacion === "buscando" ? "Buscando tu ubicación…" : "Calculando la mejor ruta…"}
      </div>
    );
  }
  return <>{children}</>;
}

function BotonAviso({ estado, onClick, texto, hecho, relleno }: { estado: EstadoAviso; onClick(): void; texto: string; hecho: string; relleno?: string }) {
  const enviado = estado === "enviado";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={estado === "enviando" || enviado}
      className={`h-[52px] w-full rounded-2xl border text-[15px] font-bold ${enviado ? "border-[#7DE2A6] bg-[#7DE2A6]/10" : "border-[#3A3A42]"}`}
      style={!enviado && relleno ? { background: relleno, borderColor: relleno } : undefined}
    >
      {enviado ? hecho : estado === "enviando" ? "Enviando…" : estado === "error" ? "No se pudo enviar · reintentar" : texto}
    </button>
  );
}
