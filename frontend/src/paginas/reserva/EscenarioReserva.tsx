import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useBarberia } from "../../core/barberia/contexto-barberia";
import { useAlmacenReserva } from "../../core/reserva/almacen-reserva";
import { calcularPasos } from "../../core/reserva/flujo";
import { useFlujoReserva } from "../../core/reserva/hooks/use-flujo-reserva";
import { useInvitacion } from "../../core/reserva/hooks/use-invitacion";
import { ID_CAPA_SUPERIOR } from "../../motion/efectos/PantallaCompleta";
import { TransicionPasos } from "../../motion/efectos/TransicionPasos";
import { variablesCss, type Tema } from "../../temas/contrato";

/** Barbero y servicio que el bot de WhatsApp ya dejó elegidos («Lo de siempre», «Reservar con Kevin»). */
export interface PreseleccionReserva {
  barbero: string | null;
  servicio: string | null;
}

/** Monta el tema: colores, intro y pasos. */
export function EscenarioReserva({ tema, invitacion, preseleccion }: { tema: Tema; invitacion: string | null; preseleccion?: PreseleccionReserva }) {
  const barberia = useBarberia();
  const iniciar = useAlmacenReserva((s) => s.iniciar);
  const elegirBarbero = useAlmacenReserva((s) => s.elegirBarbero);
  const avanzar = useAlmacenReserva((s) => s.avanzar);
  const [introVista, setIntroVista] = useState(false);
  const barberoPedido = preseleccion?.barbero ?? null;
  const servicioPedido = preseleccion?.servicio ?? null;

  useEffect(() => {
    const pasos = calcularPasos(barberia.pasosReserva);
    iniciar(pasos);
    setIntroVista(false);
    // Solo se salta lo que sigue siendo válido: un barbero activo y un servicio que él hace.
    const barbero = barberia.barberos.find((b) => b.id === barberoPedido);
    if (barbero) {
      const servicio = servicioPedido && barbero.servicioIds.includes(servicioPedido) ? servicioPedido : null;
      elegirBarbero(barbero.id, servicio);
      avanzar();
      if (servicio && pasos.includes("servicio")) avanzar();
    }
  }, [barberia.id, barberia.pasosReserva, barberia.barberos, iniciar, elegirBarbero, avanzar, tema.id, barberoPedido, servicioPedido]);

  useInvitacion(invitacion);

  // La marca de la barbería puede cambiar el color de acento del tema.
  const estilo = useMemo(() => {
    const colorMarca = barberia.tema.marca.colorPrimario;
    const tokens = typeof colorMarca === "string" ? { ...tema.tokens, acento: colorMarca } : tema.tokens;
    return variablesCss(tokens) as CSSProperties;
  }, [tema, barberia.tema.marca]);

  useEffect(() => {
    document.title = `Reserva · ${barberia.nombre}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema.tokens.colorNavegador);
  }, [barberia.nombre, tema]);

  const terminarIntro = useCallback(() => setIntroVista(true), []);
  const { Fondo, Intro } = tema.componentes;

  return (
    <div style={estilo} className="relative isolate min-h-dvh font-cuerpo text-texto antialiased">
      <Fondo />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
        {introVista ? <Pasos tema={tema} /> : <Intro alTerminar={terminarIntro} />}
      </div>
      <div id={ID_CAPA_SUPERIOR} />
    </div>
  );
}

function Pasos({ tema }: { tema: Tema }) {
  const { paso, direccion } = useFlujoReserva();
  const { Encabezado, pasos } = tema.componentes;
  const Paso = pasos[paso];

  // Cada paso empieza arriba, aunque el anterior se haya desplazado.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [paso]);

  return (
    <>
      {paso !== "confirmado" && <Encabezado />}
      <TransicionPasos clave={paso} direccion={direccion} variante={tema.transicion}>
        <Paso />
      </TransicionPasos>
    </>
  );
}
