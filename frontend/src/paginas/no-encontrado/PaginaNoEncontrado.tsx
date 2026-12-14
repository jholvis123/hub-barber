export function PaginaNoEncontrado({ mensaje = "Esta página no existe." }: { mensaje?: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#0e0f13] px-8 text-center text-white">
      <div>
        <p className="text-6xl font-bold">404</p>
        <p className="mt-3 text-white/70">{mensaje}</p>
      </div>
    </main>
  );
}
