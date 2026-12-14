// Todo /api/* va al backend en Railway (ver cloudflare/proxy-backend.ts).
import { reenviarAlBackend } from "../../cloudflare/proxy-backend";

export const onRequest = reenviarAlBackend;
