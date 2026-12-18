import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useEntrar, useSesion } from "../../core/consultas/use-sesion";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";

export function PaginaEntrar() {
  const sesion = useSesion();
  const entrar = useEntrar();
  const navegar = useNavigate();
  const desde = (useLocation().state as { desde?: string } | null)?.desde ?? "/";
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");

  if (sesion.data) return <Navigate to={desde} replace />;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    entrar.mutate({ correo, contrasena }, { onSuccess: () => navegar(desde, { replace: true }) });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-lateral px-4">
      <form onSubmit={enviar} className="w-full max-w-sm rounded-2xl bg-tarjeta p-8 shadow-2xl">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-tinta-tenue uppercase">Panel</p>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Administración de barberías</h1>
        <div className="flex flex-col gap-4">
          <Campo etiqueta="Correo" type="email" autoComplete="username" required autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} />
          <Campo
            etiqueta="Contraseña"
            type="password"
            autoComplete="current-password"
            required
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
          />
          {entrar.error && (
            <p className="rounded-lg bg-peligro-suave px-3 py-2 text-sm text-peligro" role="alert">
              {entrar.error.message}
            </p>
          )}
          <Boton type="submit" cargando={entrar.isPending} className="mt-2 w-full">
            Entrar
          </Boton>
        </div>
      </form>
    </div>
  );
}
