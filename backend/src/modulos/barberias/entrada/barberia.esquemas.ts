import { z } from "zod";
import { esquemaSlug } from "../../../compartido/http/comunes.esquemas.js";

export const esquemaParamsBarberia = z.object({ slug: esquemaSlug });
