import type { AjustesAdelantoAdmin, CuentaCobroAdmin, FiltroPagosAdelanto, PagoAdelantoAdmin, RevisionAdelantoAdmin } from "@bar/shared";
import { pedirAdmin } from "./cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/adelantos`;

/** Adelanto con el QR del banco: configuración y comprobantes por verificar. */
export const adelantosApi = {
  obtener: (barberiaId: string) => pedirAdmin<CuentaCobroAdmin>(base(barberiaId)),
  guardar: (barberiaId: string, ajustes: AjustesAdelantoAdmin) =>
    pedirAdmin<CuentaCobroAdmin>(base(barberiaId), { metodo: "PUT", cuerpo: ajustes }),
  subirQr: (barberiaId: string, archivo: File) => {
    const formulario = new FormData();
    formulario.append("foto", archivo);
    return pedirAdmin<CuentaCobroAdmin>(`${base(barberiaId)}/qr`, { metodo: "PUT", formulario });
  },
  quitarQr: (barberiaId: string) => pedirAdmin<CuentaCobroAdmin>(`${base(barberiaId)}/qr`, { metodo: "DELETE" }),
  pagos: (barberiaId: string, filtro: FiltroPagosAdelanto) =>
    pedirAdmin<PagoAdelantoAdmin[]>(`${base(barberiaId)}/pagos?filtro=${filtro}`),
  revisar: (barberiaId: string, pagoId: string, aprobado: boolean) =>
    pedirAdmin<RevisionAdelantoAdmin>(`${base(barberiaId)}/pagos/${pagoId}/revision`, { metodo: "POST", cuerpo: { aprobado } }),
};
