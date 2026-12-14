import { cerrarAviso, useAvisos } from "./avisos";

const estilos = {
  exito: "border-exito/30 bg-exito-suave text-exito",
  error: "border-peligro/30 bg-peligro-suave text-peligro",
  info: "border-linea bg-tarjeta text-tinta",
};

export function ContenedorAvisos() {
  const avisos = useAvisos();
  return (
    <div className="fixed right-4 bottom-4 z-50 flex w-80 flex-col gap-2" role="status" aria-live="polite">
      {avisos.map((a) => (
        <button
          key={a.id}
          onClick={() => cerrarAviso(a.id)}
          className={`rounded-lg border px-4 py-3 text-left text-sm font-medium shadow-sm ${estilos[a.tipo]}`}
        >
          {a.texto}
        </button>
      ))}
    </div>
  );
}
