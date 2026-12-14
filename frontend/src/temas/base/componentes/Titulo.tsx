import { Revelar } from "../../../motion/efectos/Revelar";

/** Título de paso con subtítulo opcional; aparece con un deslizamiento suave. */
export function Titulo({ texto, subtitulo }: { texto: string; subtitulo?: string }) {
  return (
    <Revelar className="px-5 pt-4 pb-5">
      {subtitulo && <p className="mb-2 text-sm text-suave">{subtitulo}</p>}
      <h1 className="titulo text-4xl text-texto">{texto}</h1>
    </Revelar>
  );
}
