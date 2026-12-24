import { useState } from "react";
import { useNavigate } from "react-router";
import { useEliminarBarberia } from "../../core/consultas/barberias";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

/** Solo el superadmin. Pide escribir el nombre: es lo más difícil de deshacer del panel. */
export function SeccionEliminarBarberia({ barberiaId, nombre }: { barberiaId: string; nombre: string }) {
  const eliminar = useEliminarBarberia(barberiaId);
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const coincide = texto.trim() === nombre.trim();
  const cerrar = () => {
    if (eliminar.isPending) return;
    setAbierto(false);
    setTexto("");
  };
  const confirmar = () =>
    eliminar.mutate(texto, {
      onSuccess: (r) => {
        avisar(r.resultado === "eliminado" ? `${nombre}: eliminada.` : `${nombre}: eliminada. Su caja, cobros y pagos se conservan.`);
        navegar("/", { replace: true });
      },
      onError: avisarError,
    });

  return (
    <Tarjeta titulo="Eliminar barbería" descripcion="Desaparece del panel, de la web y del bot, y su equipo pierde el acceso.">
      <div className="flex flex-col gap-3 p-5 text-sm">
        <p className="text-tinta-suave">
          Si nunca tuvo citas ni cobros, se borra con todo lo suyo. Si ya tiene historial, se guarda su caja, cobros y pagos;
          su enlace y su número de WhatsApp quedan libres para otra barbería.
        </p>
        <div><Boton variante="peligro" onClick={() => setAbierto(true)}>Eliminar barbería</Boton></div>
      </div>
      <Dialogo abierto={abierto} alCerrar={cerrar} titulo={`Eliminar ${nombre}`}
        pie={<>
          <Boton variante="secundario" onClick={cerrar} disabled={eliminar.isPending} autoFocus>Cancelar</Boton>
          <Boton variante="peligro" onClick={confirmar} disabled={!coincide} cargando={eliminar.isPending}>Eliminar barbería</Boton>
        </>}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (coincide) confirmar(); }}>
          <p className="text-sm">No se puede deshacer. Para confirmar, escribe el nombre de la barbería: <strong>{nombre}</strong></p>
          <Campo etiqueta="Nombre de la barbería" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" spellCheck={false} />
        </form>
      </Dialogo>
    </Tarjeta>
  );
}
