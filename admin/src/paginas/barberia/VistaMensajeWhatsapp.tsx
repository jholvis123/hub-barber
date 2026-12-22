import type { RespuestaSimuladorWhatsapp } from "@bar/shared";

export function VistaMensajeWhatsapp({ texto, vista }: Pick<RespuestaSimuladorWhatsapp, "texto" | "vista">) {
  return <>
    {vista?.imagen && <img className="mb-2 max-h-48 w-full rounded-lg object-contain" src={vista.imagen.url}
      alt={vista.imagen.alt} loading="lazy" referrerPolicy="no-referrer" />}
    <p className="whitespace-pre-wrap break-words">{texto}</p>
    {!!vista?.opciones.length && <div className="mt-2 border-t border-linea pt-2">
      <p className="text-xs text-tinta-suave">{vista.tipoOpciones === "lista" ? "Lista de WhatsApp" : "Botones de WhatsApp"}</p>
      <ul className="grid gap-1">
        {vista.opciones.map((opcion, i) => <li className="rounded-md bg-papel px-2 py-1" key={i}>
          {opcion.titulo}{vista.tipoOpciones === "lista" && opcion.descripcion && <span className="block text-xs text-tinta-suave">{opcion.descripcion}</span>}
        </li>)}
      </ul>
    </div>}
  </>;
}
