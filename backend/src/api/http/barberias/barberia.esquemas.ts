import { z } from "zod";
import { esquemaSlug } from "../compartido/comunes.esquemas.js";

export const esquemaParamsBarberia = z.object({ slug: esquemaSlug });
