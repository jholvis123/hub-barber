import type { RolEquipo } from "@bar/shared";
import { useEffect, useState, type FormEvent } from "react";
import { useBarberos } from "../../core/consultas/barberos";
import { useCrearUsuario, useUsuarios } from "../../core/consultas/usuarios";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Campo, Selector } from "../../ui/componentes/Campo";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { AYUDA_ROL, NOMBRE_ROL } from "./roles";

interface Props {
  abierto: boolean;
  alCerrar: () => void;
  barberias: { id: string; nombre: string }[];
  barberiaInicial: string;
}

const VACIO = { nombre: "", correo: "", contrasena: "", barberoId: "" };

export function DialogoNuevoUsuario({ abierto, alCerrar, barberias, barberiaInicial }: Props) {
  const crear = useCrearUsuario();
  const [rol, setRol] = useState<RolEquipo>("CAJERO");
  const [barberiaId, setBarberiaId] = useState(barberiaInicial);
  const [v, setV] = useState(VACIO);
  useEffect(() => { if (abierto) setBarberiaId(barberiaInicial); }, [abierto, barberiaInicial]);

  // Para el barbero: solo los de esa barbería que aún no tienen cuenta.
  const barberos = useBarberos(barberiaId);
  const cuentas = useUsuarios({ barberiaId, rol: "BARBERO" });
  const conCuenta = new Set(cuentas.data?.map((u) => u.barberoId));
  const libres = barberos.data?.filter((b) => b.activo && !conCuenta.has(b.id)) ?? [];

  const corta = v.contrasena.length > 0 && v.contrasena.length < 12;
  const faltaBarbero = rol === "BARBERO" && !v.barberoId;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (corta || faltaBarbero) return;
    const comun = { barberiaId, correo: v.correo, contrasena: v.contrasena };
    const datos = rol === "BARBERO" ? { ...comun, rol, barberoId: v.barberoId } : { ...comun, rol, nombre: v.nombre };
    crear.mutate(datos, {
      onSuccess: () => {
        avisar("Usuario creado. Pásale su correo y contraseña; podrá cambiarla en Mi cuenta.");
        setV(VACIO);
        alCerrar();
      },
      onError: avisarError,
    });
  };

  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Nuevo usuario">
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span id="rol-nuevo" className="text-xs font-semibold text-tinta-suave">Rol</span>
          <div role="radiogroup" aria-labelledby="rol-nuevo" className="grid grid-cols-3 gap-1 rounded-xl bg-papel p-1">
            {(["DUENO", "CAJERO", "BARBERO"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={rol === r}
                onClick={() => setRol(r)}
                className={`min-h-10 rounded-lg text-sm font-semibold ${rol === r ? "bg-tarjeta text-tinta shadow-sm ring-1 ring-linea" : "text-tinta-suave"}`}
              >
                {NOMBRE_ROL[r]}
              </button>
            ))}
          </div>
          <p className="text-xs text-tinta-tenue">{AYUDA_ROL[rol]}</p>
        </div>

        <Selector etiqueta="Barbería" value={barberiaId} onChange={(e) => { setBarberiaId(e.target.value); setV({ ...v, barberoId: "" }); }}>
          {barberias.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
        </Selector>

        {rol === "BARBERO" ? (
          <Selector
            etiqueta="Barbero"
            required
            value={v.barberoId}
            onChange={(e) => setV({ ...v, barberoId: e.target.value })}
            ayuda={libres.length === 0 && !barberos.isPending ? "Todos los barberos activos de esta barbería ya tienen cuenta." : "Solo aparecen los que aún no tienen cuenta."}
          >
            <option value="">Elige un barbero</option>
            {libres.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
          </Selector>
        ) : (
          <Campo etiqueta="Nombre" required minLength={2} maxLength={80} value={v.nombre} onChange={(e) => setV({ ...v, nombre: e.target.value })} />
        )}

        <Campo etiqueta="Correo" type="email" required value={v.correo} onChange={(e) => setV({ ...v, correo: e.target.value })} />
        <Campo
          etiqueta="Contraseña inicial"
          type="text"
          autoComplete="off"
          required
          value={v.contrasena}
          onChange={(e) => setV({ ...v, contrasena: e.target.value })}
          error={corta ? "Mínimo 12 caracteres" : null}
          ayuda="Mínimo 12 caracteres. Podrá cambiarla después."
        />
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={alCerrar} disabled={crear.isPending}>Cancelar</Boton>
          <Boton type="submit" cargando={crear.isPending} disabled={corta || faltaBarbero}>Crear usuario</Boton>
        </div>
      </form>
    </Dialogo>
  );
}
