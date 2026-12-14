import { Link } from "react-router";
import { useActividad, useBarberias } from "../../core/consultas/barberias";
import { describirAccion, resumirDetalles } from "../../core/utilidades/actividad";
import { fechaCorta } from "../../core/utilidades/zona-horaria";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";

/** Últimos cambios hechos desde el panel (quién, qué, cuándo). */
export function ListaActividad({ barberiaId, zona = "America/La_Paz" }: { barberiaId?: string; zona?: string }) {
  const { data, isPending, error, refetch } = useActividad(barberiaId);
  const barberias = useBarberias();
  const nombreBarberia = (id: string | null) => barberias.data?.find((b) => b.id === id)?.nombre;

  if (isPending) return <Cargando />;
  if (error) return <ErrorCarga error={error} alReintentar={() => void refetch()} />;
  if (data.length === 0) return <Vacio titulo="Sin actividad todavía" />;

  return (
    <ol className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
      {data.map((e) => {
        const detalle = resumirDetalles(e.detalles);
        return (
          <li key={e.id} className="flex gap-4 border-b border-linea px-5 py-3 text-sm last:border-0">
            <span className="w-36 shrink-0 text-xs text-tinta-tenue tabular-nums">{fechaCorta(e.creadoEn, zona)}</span>
            <div className="min-w-0 flex-1">
              <p>
                <span className="font-semibold">{e.administrador?.nombre ?? "Sistema"}</span> · {describirAccion(e.accion)}
                {!barberiaId && e.barberiaId && nombreBarberia(e.barberiaId) && (
                  <>
                    {" en "}
                    <Link to={`/barberias/${e.barberiaId}`} className="font-medium text-acento hover:underline">
                      {nombreBarberia(e.barberiaId)}
                    </Link>
                  </>
                )}
              </p>
              {detalle && <p className="truncate text-xs text-tinta-tenue">{detalle}</p>}
            </div>
            {e.ip && <span className="shrink-0 font-mono text-[11px] text-tinta-tenue">{e.ip}</span>}
          </li>
        );
      })}
    </ol>
  );
}
