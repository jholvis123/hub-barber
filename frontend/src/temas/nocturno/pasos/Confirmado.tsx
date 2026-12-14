import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { PantallaCompleta } from "../../../motion/efectos/PantallaCompleta";
import { TextoPorLetras } from "../../../motion/primitivas/TextoPorLetras";
import { Confirmado as ConfirmadoBase } from "../../base/pasos/Confirmado";

/** Primero una pantalla naranja "¡CITA AGENDADA!", luego el resumen del tema base. */
export function Confirmado() {
  const [celebrando, setCelebrando] = useState(true);
  return (
    <>
      {!celebrando && <ConfirmadoBase />}
      <AnimatePresence>
        {celebrando && (
          <PantallaCompleta fondo="var(--t-acento)" colorTexto="var(--t-sobre-acento)" alTerminar={() => setCelebrando(false)} duracion={1700}>
            <p className="titulo text-6xl leading-[0.95]">
              <TextoPorLetras texto="¡CITA" retraso={0.3} />
              <br />
              <TextoPorLetras texto="AGENDADA!" retraso={0.5} />
            </p>
          </PantallaCompleta>
        )}
      </AnimatePresence>
    </>
  );
}
