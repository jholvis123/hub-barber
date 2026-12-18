import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { useEntrar, useSesion } from "../../core/consultas/use-sesion";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { IconoPanel } from "../../app/EstructuraPanel";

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
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-papel lg:grid-cols-[minmax(22rem,0.9fr)_minmax(26rem,1.1fr)] lg:grid-rows-1">
      <div className="flex flex-col justify-between gap-6 bg-lateral px-6 py-6 text-sobre-lateral sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-acento-suave text-acento-oscuro"><IconoPanel nombre="servicios" /></span>
          <span className="text-sm font-semibold tracking-wide">Barberías · Panel de gestión</span>
        </div>
        <div className="hidden max-w-md lg:block">
          <p className="font-editorial text-6xl leading-[0.98] text-balance xl:text-7xl">Tu barbería, en orden.</p>
          <p className="mt-5 max-w-xs text-base leading-relaxed text-sobre-lateral/75">Una agenda para trabajar el día, atender a tus clientes y organizar a tu equipo.</p>
        </div>
        <div className="hidden border-t border-linea pt-4 text-xs text-sobre-lateral/75 lg:block">Acceso para administradores, dueños, cajeros y barberos</div>
      </div>
      <div className="grid items-center px-5 py-9 sm:px-10">
        <form method="post" onSubmit={enviar} className="mx-auto w-full max-w-md rounded-2xl border border-linea bg-tarjeta p-6 sm:p-9">
          <h1 className="panel-titulo">Entra a tu panel</h1>
          <p className="mt-2 mb-7 text-sm text-tinta-suave">Usa el correo y la contraseña de tu cuenta.</p>
          <div className="flex flex-col gap-4">
            <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
            <Campo
              etiqueta="Contraseña"
              name="contrasena"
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
            <Boton type="submit" cargando={entrar.isPending} className="mt-2 min-h-12 w-full">
              Entrar
            </Boton>
          </div>
        </form>
      </div>
    </main>
  );
}
