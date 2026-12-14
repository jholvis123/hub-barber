import { useEffect, useState } from "react";
import { useGuardarHorario, useHorario } from "../../core/consultas/barberos";
import { DIAS_SEMANA, horaAMinutos, minutosAHora } from "../../core/utilidades/horas";
import {
  aFranjas,
  aSemana,
  erroresDelDia,
  horasSemanales,
  MAX_FRANJAS_DIA,
  semanaValida,
  type FranjaEditable,
  type SemanaEditable,
} from "../../core/utilidades/horario-semana";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const FRANJA_NUEVA: FranjaEditable = { inicio: "09:00", fin: "13:00" };

export function EditorHorario({ barberiaId, barberoId }: { barberiaId: string; barberoId: string }) {
  const horario = useHorario(barberiaId, barberoId);
  const guardar = useGuardarHorario(barberiaId, barberoId);
  const [semana, setSemana] = useState<SemanaEditable | null>(null);
  const original = horario.data ? JSON.stringify(aSemana(horario.data.franjas)) : null;

  // Al cargar (o tras guardar) se toma lo que dice el servidor.
  useEffect(() => {
    if (horario.data) setSemana(aSemana(horario.data.franjas));
  }, [horario.data]);

  if (horario.isPending || !semana)
    return (
      <Tarjeta titulo="Horario semanal">
        {horario.error ? <ErrorCarga error={horario.error} alReintentar={() => void horario.refetch()} /> : <Cargando />}
      </Tarjeta>
    );

  const cambiado = JSON.stringify(semana) !== original;
  const valida = semanaValida(semana);
  const cambiarDia = (dia: number, franjas: FranjaEditable[]) => setSemana((s) => ({ ...s!, [dia]: franjas }));
  const copiarLunes = () =>
    setSemana((s) => {
      const lunes = s![1] ?? [];
      return { ...s!, 2: [...lunes], 3: [...lunes], 4: [...lunes], 5: [...lunes], 6: [...lunes] };
    });

  return (
    <Tarjeta
      titulo="Horario semanal"
      descripcion={`Horas en que atiende, en la hora de la barbería. Total: ${horasSemanales(semana).toLocaleString("es-BO")} h por semana.`}
      acciones={
        <>
          <Boton pequeno variante="secundario" onClick={copiarLunes} disabled={(semana[1] ?? []).length === 0} title="Copiar el horario del lunes de martes a sábado">
            Lunes → Lun–Sáb
          </Boton>
          {cambiado && (
            <Boton pequeno variante="fantasma" onClick={() => setSemana(aSemana(horario.data!.franjas))}>
              Descartar
            </Boton>
          )}
          <Boton
            pequeno
            disabled={!cambiado || !valida}
            cargando={guardar.isPending}
            onClick={() => guardar.mutate(aFranjas(semana), { onSuccess: () => avisar("Horario guardado"), onError: avisarError })}
          >
            Guardar horario
          </Boton>
        </>
      }
      sinRelleno
    >
      <ul>
        {DIAS_SEMANA.map((d) => (
          <FilaDia key={d.valor} nombre={d.nombre} franjas={semana[d.valor] ?? []} alCambiar={(f) => cambiarDia(d.valor, f)} />
        ))}
      </ul>
    </Tarjeta>
  );
}

function FilaDia({ nombre, franjas, alCambiar }: { nombre: string; franjas: FranjaEditable[]; alCambiar: (f: FranjaEditable[]) => void }) {
  const errores = erroresDelDia(franjas);
  const editar = (i: number, cambio: Partial<FranjaEditable>) => alCambiar(franjas.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  const agregar = () => {
    // La nueva franja empieza una hora después de la última (tras el descanso) y dura hasta 4 h.
    const ultimaFin = franjas.length ? (horaAMinutos(franjas.at(-1)!.fin) ?? 0) : null;
    if (ultimaFin === null) return alCambiar([FRANJA_NUEVA]);
    const inicio = Math.min(ultimaFin + 60, 1380);
    alCambiar([...franjas, { inicio: minutosAHora(inicio), fin: minutosAHora(Math.min(inicio + 240, 1440)) }]);
  };

  return (
    <li className="flex gap-4 border-b border-linea px-5 py-3 last:border-0">
      <span className={`w-24 pt-1.5 text-sm font-semibold ${franjas.length ? "" : "text-tinta-tenue"}`}>{nombre}</span>
      <div className="flex flex-1 flex-col gap-2">
        {franjas.length === 0 && <span className="pt-1.5 text-sm text-tinta-tenue">No atiende</span>}
        {franjas.map((f, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              type="time"
              step={300}
              aria-label={`${nombre}: entrada`}
              value={f.inicio}
              onChange={(e) => editar(i, { inicio: e.target.value })}
              className="h-8 rounded-md border border-linea px-2 text-sm tabular-nums"
            />
            <span className="text-tinta-tenue">a</span>
            <input
              type="time"
              step={300}
              aria-label={`${nombre}: salida`}
              value={f.fin === "24:00" ? "23:59" : f.fin}
              onChange={(e) => editar(i, { fin: e.target.value === "23:59" ? "24:00" : e.target.value })}
              className="h-8 rounded-md border border-linea px-2 text-sm tabular-nums"
            />
            <button type="button" onClick={() => alCambiar(franjas.filter((_, j) => j !== i))} className="px-1 text-xs text-tinta-tenue hover:text-peligro" aria-label="Quitar franja">
              Quitar
            </button>
            {errores[i] && <span className="text-xs text-peligro">{errores[i]}</span>}
          </div>
        ))}
      </div>
      <Boton pequeno variante="fantasma" onClick={agregar} disabled={franjas.length >= MAX_FRANJAS_DIA}>
        {franjas.length ? "+ Franja" : "+ Atiende"}
      </Boton>
    </li>
  );
}
