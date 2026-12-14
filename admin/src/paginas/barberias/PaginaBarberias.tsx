import { Link } from "react-router";
import { useBarberias } from "../../core/consultas/barberias";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";

export function PaginaBarberias() {
  const { data, isPending, error, refetch } = useBarberias();

  return (
    <>
      <Encabezado
        titulo="Barberías"
        subtitulo={data ? `${data.length} en total · ${data.filter((b) => b.activa).length} activas` : undefined}
        acciones={
          <Link to="/barberias/nueva" className="inline-flex h-10 items-center rounded-lg bg-acento px-4 text-sm font-medium text-white hover:bg-acento-oscuro">
            Nueva barbería
          </Link>
        }
      />
      {isPending ? (
        <Cargando />
      ) : error ? (
        <ErrorCarga error={error} alReintentar={() => void refetch()} />
      ) : data.length === 0 ? (
        <Vacio titulo="Todavía no hay barberías">Crea la primera y luego carga sus servicios y barberos.</Vacio>
      ) : (
        <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea bg-papel/60 text-xs text-tinta-tenue">
              <tr>
                <th className="px-5 py-3 font-semibold">Barbería</th>
                <th className="px-5 py-3 font-semibold">Estado</th>
                <th className="px-5 py-3 text-right font-semibold">Barberos</th>
                <th className="px-5 py-3 text-right font-semibold">Servicios</th>
                <th className="px-5 py-3 text-right font-semibold">Citas próximas</th>
              </tr>
            </thead>
            <tbody>
              {data.map((b) => (
                <tr key={b.id} className="border-b border-linea last:border-0 hover:bg-papel/50">
                  <td className="px-5 py-3">
                    <Link to={`/barberias/${b.id}`} className="font-semibold hover:text-acento">
                      {b.nombre}
                    </Link>
                    <span className="block text-xs text-tinta-tenue">/{b.slug}</span>
                  </td>
                  <td className="px-5 py-3">{b.activa ? <Insignia tono="exito">Activa</Insignia> : <Insignia tono="alerta">Inactiva</Insignia>}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{b.totales.barberosActivos}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{b.totales.serviciosActivos}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{b.totales.reservasProximas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
