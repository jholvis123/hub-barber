import { z } from "zod";
import { esquemaSlug } from "../../../../compartido/presentacion/http/esquemas/comunes.esquemas.js";

export const esquemaParamsBarberia = z.object({ slug: esquemaSlug });
