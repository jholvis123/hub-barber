import { useState, type FormEvent } from "react";
import { useCambiarActivoDueno, useCrearDueno, useDuenos, useEliminarDueno } from "../../core/consultas/duenos";
import { fechaCorta } from "../../core/utilidades/zona-horaria";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { BotonEliminar } from "../../ui/componentes/BotonEliminar";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

/** Cuentas con las que el dueño entra a su panel. */
export function SeccionDuenos({ barberiaId, zona }: { barberiaId: string; zona: string }) {
  const duenos = useDuenos(barberiaId);
  const cambiarActivo = useCambiarActivoDueno(barberiaId);
  const eliminar = useEliminarDueno(barberiaId);
  const [creando, setCreando] = useState(false);

  return (
    <Tarjeta
      titulo="Acceso del propietario"
      descripcion="El propietario gestiona la agenda y atiende su bandeja de WhatsApp sin acceso a la configuración técnica."
      acciones={
        <Boton pequeno onClick={() => setCreando(true)}>
          Crear acceso
        </Boton>
      }
      sinRelleno
    >
      {duenos.isPending ? (
        <div className="p-5"><Cargando /></div>
      ) : duenos.error ? (
        <div className="p-5"><ErrorCarga error={duenos.error} alReintentar={() => void duenos.refetch()} /></div>
      ) : duenos.data.length === 0 ? (
        <p className="px-5 py-4 text-sm text-tinta-tenue">Todavía no tiene acceso.</p>
      ) : (
        <ul>
          {duenos.data.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 border-b border-linea px-5 py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{d.nombre}</p>
                <p className="truncate text-xs text-tinta-tenue">
                  {d.correo} · {d.ultimoIngresoEn ? `último ingreso ${fechaCorta(d.ultimoIngresoEn, zona)}` : "nunca entró"}
                </p>
              </div>
              {!d.activo && <Insignia>Desactivado</Insignia>}
              <Boton
                pequeno
                variante={d.activo ? "peligro" : "secundario"}
                disabled={cambiarActivo.isPending}
                onClick={() =>
                  cambiarActivo.mutate(
                    { duenoId: d.id, activo: !d.activo },
                    { onSuccess: () => avisar(d.activo ? "Acceso desactivado" : "Acceso activado"), onError: avisarError },
                  )
                }
              >
                {d.activo ? "Desactivar" : "Activar"}
              </Boton>
              <ConfirmarAccion titulo={`Eliminar a ${d.nombre}`} textoConfirmar="Eliminar dueño" peligro
                mensaje={`${d.correo} ya no podrá entrar al panel y se cierran sus sesiones. Lo que hizo queda en la actividad.`}
                alConfirmar={() => eliminar.mutateAsync(d.id).then(() => avisar(`${d.nombre}: eliminado.`), avisarError)}>
                {(abrir) => <BotonEliminar etiqueta={`Eliminar a ${d.nombre}`} onClick={abrir} disabled={eliminar.isPending} />}
              </ConfirmarAccion>
            </li>
          ))}
        </ul>
      )}
      <DialogoNuevoDueno barberiaId={barberiaId} abierto={creando} alCerrar={() => setCreando(false)} />
    </Tarjeta>
  );
}

function DialogoNuevoDueno({ barberiaId, abierto, alCerrar }: { barberiaId: string; abierto: boolean; alCerrar: () => void }) {
  const crear = useCrearDueno(barberiaId);
  const [v, setV] = useState({ nombre: "", correo: "", contrasena: "" });
  const corta = v.contrasena.length > 0 && v.contrasena.length < 12;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (corta) return;
    crear.mutate(v, {
      onSuccess: () => {
        avisar("Acceso creado. Pásale su correo y contraseña; podrá cambiarla en Ajustes.");
        setV({ nombre: "", correo: "", contrasena: "" });
        alCerrar();
      },
      onError: avisarError,
    });
  };

  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Acceso para el dueño">
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <Campo etiqueta="Nombre" required minLength={2} maxLength={80} autoFocus value={v.nombre} onChange={(e) => setV({ ...v, nombre: e.target.value })} />
        <Campo etiqueta="Correo" type="email" required value={v.correo} onChange={(e) => setV({ ...v, correo: e.target.value })} />
        <Campo
          etiqueta="Contraseña inicial"
          type="text"
          autoComplete="off"
          required
          value={v.contrasena}
          onChange={(e) => setV({ ...v, contrasena: e.target.value })}
          error={corta ? "Mínimo 12 caracteres" : null}
          ayuda="Mínimo 12 caracteres. El dueño puede cambiarla después."
        />
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={crear.isPending}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={crear.isPending} disabled={corta}>
            Crear
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
