import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useBarberia } from "../../core/barberia/contexto/contexto-barberia";
import { useAlmacenReserva } from "../../core/reserva/estado/almacen-reserva";
import { calcularPasos } from "../../core/reserva/flujo/flujo";
import { useFlujoReserva } from "../../core/reserva/hooks/use-flujo-reserva";
import { useInvitacion } from "../../core/reserva/hooks/use-invitacion";
import { ID_CAPA_SUPERIOR } from "../../motion/efectos/PantallaCompleta";
import { TransicionPasos } from "../../motion/transiciones/TransicionPasos";
import { variablesCss, type Tema } from "../../temas/contrato";

/** Monta el tema: aplica sus colores (más los de la marca), muestra la intro y luego los pasos animados. */
export function EscenarioReserva({ tema, invitacion }: { tema: Tema; invitacion: string | null }) {
  const barberia = useBarberia();
  const iniciar = useAlmacenReserva((s) => s.iniciar);
  const [introVista, setIntroVista] = useState(false);

  useEffect(() => {
    iniciar(calcularPasos(barberia.pasosReserva));
    setIntroVista(false);
  }, [barberia.id, barberia.pasosReserva, iniciar, tema.id]);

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
