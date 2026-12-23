import { useRef, useState } from "react";
import { useTrabajosBarbero } from "../../core/consultas/barberos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const MB_MAX = 10;
const MAX_TRABAJOS = 12;

/** Portafolio: fotos de cortes, peinados, uñas... Se ven en el perfil del tema Salón. */
export function SeccionTrabajos({ barberiaId, barberoId, nombre }: { barberiaId: string; barberoId: string; nombre: string }) {
  const { lista, subir, quitar, ordenar } = useTrabajosBarbero(barberiaId, barberoId);
  const entrada = useRef<HTMLInputElement>(null);
  const [titulo, setTitulo] = useState("");
  const trabajos = lista.data ?? [];
  const lleno = trabajos.length >= MAX_TRABAJOS;
  const ocupado = subir.isPending || quitar.isPending || ordenar.isPending;

  const elegir = (archivo: File | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith("image/")) return avisar("Elige una imagen (JPG, PNG o WebP)", "error");
    if (archivo.size > MB_MAX * 1024 * 1024) return avisar(`La imagen pesa más de ${MB_MAX} MB`, "error");
    subir.mutate({ archivo, titulo }, { onSuccess: () => { setTitulo(""); avisar("Trabajo agregado"); }, onError: avisarError });
  };

  const mover = (indice: number, paso: -1 | 1) => {
    const ids = trabajos.map((t) => t.id);
    const destino = indice + paso;
    if (destino < 0 || destino >= ids.length) return;
    [ids[indice], ids[destino]] = [ids[destino]!, ids[indice]!];
    ordenar.mutate(ids, { onError: avisarError });
  };

  return (
    <Tarjeta
      titulo="Sus trabajos"
      descripcion={`Fotos de lo que hace ${nombre} (hasta ${MAX_TRABAJOS}). Mejor verticales. El cliente las ve en su perfil antes de reservar.`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <Campo etiqueta="Título (opcional)" placeholder="Ej. Balayage miel con ondas" maxLength={60} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </div>
          <input
            ref={entrada}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label="Foto del trabajo"
            onChange={(e) => {
              elegir(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Boton onClick={() => entrada.current?.click()} disabled={ocupado || lleno}>
            {subir.isPending ? "Subiendo…" : lleno ? "Máximo alcanzado" : "Subir trabajo"}
          </Boton>
        </div>

        {lista.isLoading ? (
          <p className="text-sm text-tinta-tenue">Cargando…</p>
        ) : trabajos.length === 0 ? (
          <p className="rounded-lg border border-dashed border-linea p-4 text-center text-sm text-tinta-tenue">
            Aún no hay trabajos. Sube 3 o más para que su perfil luzca completo.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {trabajos.map((t, i) => (
              <li key={t.id} className="flex flex-col gap-1.5">
                <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-linea bg-papel">
                  <img src={t.url} alt={t.titulo ?? `Trabajo ${i + 1} de ${nombre}`} className="absolute inset-0 size-full object-cover" loading="lazy" />
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-white/90 px-2 text-xs font-semibold">{i + 1}</span>
                </div>
                <p className="truncate text-xs text-tinta-tenue">{t.titulo ?? "Sin título"}</p>
                <div className="flex gap-1">
                  <Boton pequeno variante="fantasma" aria-label="Mover antes" onClick={() => mover(i, -1)} disabled={ocupado || i === 0}>←</Boton>
                  <Boton pequeno variante="fantasma" aria-label="Mover después" onClick={() => mover(i, 1)} disabled={ocupado || i === trabajos.length - 1}>→</Boton>
                  <Boton
                    pequeno
                    variante="fantasma"
                    onClick={() => quitar.mutate(t.id, { onSuccess: () => avisar("Trabajo quitado"), onError: avisarError })}
                    disabled={ocupado}
                  >
                    Quitar
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tarjeta>
  );
}
