import { useState, type ReactNode } from "react";
import { Boton } from "./Boton";
import { Dialogo } from "./Dialogo";

interface Props {
  titulo: string;
  mensaje: ReactNode;
  textoConfirmar: string;
  peligro?: boolean;
  alConfirmar: () => Promise<unknown>;
  children: (abrir: () => void) => ReactNode;
}

/** Envuelve una acción delicada con una ventana de confirmación. */
export function ConfirmarAccion({ titulo, mensaje, textoConfirmar, peligro = false, alConfirmar, children }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const confirmar = async () => {
    setOcupado(true);
    try {
      await alConfirmar();
      setAbierto(false);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <>
      {children(() => setAbierto(true))}
      <Dialogo
        abierto={abierto}
        alCerrar={() => !ocupado && setAbierto(false)}
        titulo={titulo}
        pie={
          <>
            <Boton variante="secundario" onClick={() => setAbierto(false)} disabled={ocupado} autoFocus={peligro}>
              Cancelar
            </Boton>
            <Boton variante={peligro ? "peligro" : "primario"} onClick={confirmar} cargando={ocupado}>
              {textoConfirmar}
            </Boton>
          </>
        }
      >
        <div className="text-sm text-tinta-suave">{mensaje}</div>
      </Dialogo>
    </>
  );
}
