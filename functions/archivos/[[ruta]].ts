// Fotos de barberos y logos: las sirve el backend (ver cloudflare/proxy-backend.ts).
import { reenviarAlBackend } from "../../cloudflare/proxy-backend";

export const onRequest = reenviarAlBackend;
