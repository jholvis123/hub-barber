import { useState } from "react";
import { Link, Outlet } from "react-router";
import type { GrupoNoEntendido } from "../../core/api/guion-bot";
import { useAsignarNoEntendida, useEstadoFichas, useGuion, useIgnorarNoEntendida, useNoEntendidas, useRestaurarGuion, useVersionesGuion } from "../../core/consultas/guion-bot";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Selector } from "../../ui/componentes/Campo";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Pestanas } from "../../ui/componentes/Pestanas";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

/** Marco de la sección «Bot de WhatsApp» del superadmin. */
export function MarcoGuion() {
  const pendientes = useNoEntendidas().data?.grupos.length ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <Encabezado titulo="Bot de WhatsApp" subtitulo="El guion es el mismo para todas las barberías; cada una pone sus datos en su ficha." />
      <Pestanas pestanas={[
        { a: "/guion-bot", texto: "Guion", fin: true },
        { a: "/guion-bot/no-entendidas", texto: pendientes ? `No entendidas (${pendientes})` : "No entendidas" },
        { a: "/guion-bot/fichas", texto: "Fichas de las barberías" },
        { a: "/guion-bot/versiones", texto: "Versiones" },
      ]} />
      <Outlet />
    </div>
  );
}

export function PaginaNoEntendidas() {
  const consulta = useNoEntendidas();
  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  if (!consulta.data.grupos.length) return <Vacio titulo="Nada pendiente">Cuando el bot no entienda una pregunta, aparecerá aquí para enseñársela.</Vacio>;
  return (
    <Tarjeta sinRelleno titulo="Preguntas que el bot no entendió" descripcion="Agrupadas por frase. Asígnala a una situación y el bot la entenderá cuando publiques.">
      <ul className="divide-y divide-linea">
        {consulta.data.grupos.map((g) => <FilaNoEntendida key={g.normalizado} g={g} />)}
      </ul>
    </Tarjeta>
  );
}

function FilaNoEntendida({ g }: { g: GrupoNoEntendido }) {
  const guion = useGuion();
  const asignar = useAsignarNoEntendida();
  const ignorar = useIgnorarNoEntendida();
  const [situacion, setSituacion] = useState("");
  const opciones = (guion.data?.situaciones ?? []).filter((s) => !s.motor && !s.equipo && !s.soloBoton);
  return (
    <li className="flex flex-wrap items-end gap-3 px-5 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">«{g.ejemplo}»</p>
        <p className="text-xs text-tinta-tenue">{g.cantidad} {g.cantidad === 1 ? "vez" : "veces"} · {g.barberias} {g.barberias === 1 ? "barbería" : "barberías"} · última {new Date(g.ultimo).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" })}</p>
      </div>
      <div className="w-56">
        <Selector etiqueta="Es la situación" value={situacion} onChange={(e) => setSituacion(e.target.value)}>
          <option value="">Elegir…</option>
          {opciones.map((s) => <option key={s.id} value={s.id}>{s.titulo}</option>)}
        </Selector>
      </div>
      <Boton pequeno disabled={!situacion} cargando={asignar.isPending}
        onClick={() => asignar.mutate({ normalizado: g.normalizado, situacion, frase: g.ejemplo }, {
          onSuccess: () => avisar("Frase agregada al borrador del guion"), onError: avisarError })}>Asignar</Boton>
      <Boton pequeno variante="fantasma" cargando={ignorar.isPending}
        onClick={() => ignorar.mutate(g.normalizado, { onSuccess: () => avisar("Ignorada"), onError: avisarError })}>Ignorar</Boton>
    </li>
  );
}

const NOMBRE_DATO: Record<string, string> = { horario: "horario", direccion: "dirección", pagos: "formas de pago" };

export function PaginaFichas() {
  const consulta = useEstadoFichas();
  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  const lista = [...consulta.data.barberias].sort((a, b) => Number(a.lista) - Number(b.lista) || a.nombre.localeCompare(b.nombre));
  return (
    <Tarjeta sinRelleno titulo="Fichas para el bot" descripcion="Sin horario, dirección o formas de pago, el bot responde «no tengo ese dato» y ofrece preguntar al equipo.">
      <ul className="divide-y divide-linea">
        {lista.map((b) => (
          <li key={b.barberiaId} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span className="flex-1 text-sm font-medium">{b.nombre}</span>
            {b.lista ? <Insignia tono="exito">Lista</Insignia> : <Insignia tono="alerta">Falta: {b.faltantes.map((d) => NOMBRE_DATO[d] ?? d).join(", ")}</Insignia>}
            {b.opcionales > 0 && <span className="text-xs text-tinta-tenue">{b.opcionales} datos opcionales vacíos</span>}
            <Link className="text-sm font-semibold underline underline-offset-4" to={`/barberias/${b.barberiaId}#ficha-bot`}>Completar</Link>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

export function PaginaVersiones() {
  const consulta = useVersionesGuion();
  const restaurar = useRestaurarGuion();
  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  if (!consulta.data.versiones.length) return <Vacio titulo="Sin versiones publicadas">El bot usa los textos por defecto.</Vacio>;
  return (
    <Tarjeta sinRelleno titulo="Versiones publicadas">
      <ul className="divide-y divide-linea">
        {consulta.data.versiones.map((v, i) => (
          <li key={v.version} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span className="text-sm font-semibold">Versión {v.version}</span>
            {i === 0 && <Insignia tono="exito">En uso</Insignia>}
            <span className="flex-1 text-sm text-tinta-suave">{v.nota ?? "Sin nota"} · {v.cambios} {v.cambios === 1 ? "situación cambiada" : "situaciones cambiadas"}</span>
            <span className="text-xs text-tinta-tenue">{v.publicadaEn && new Date(v.publicadaEn).toLocaleString("es-BO", { dateStyle: "medium", timeStyle: "short" })}</span>
            {i > 0 && <Boton pequeno variante="secundario" cargando={restaurar.isPending && restaurar.variables === v.version}
              onClick={() => restaurar.mutate(v.version, { onSuccess: () => avisar(`Versión ${v.version} copiada al borrador: revísala y publícala`), onError: avisarError })}>
              Volver a esta</Boton>}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
