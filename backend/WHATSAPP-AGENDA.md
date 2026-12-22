# Agenda conversacional de WhatsApp

## Causa raíz

La consulta de horarios reutilizaba la secuencia de selección de una reserva. Para consultar se exigían servicio, barbero y día; al no encontrar cupos, la rama de un día limpiaba `fecha` y volvía a preguntarla. Los seguimientos abiertos carecían de una operación de búsqueda; se interpretaban como otra consulta de un solo día. Al iniciar ciertos flujos también se descartaban barbero o fecha que ya habían llegado. Se corrigió además el tratamiento de fechas ISO para que un dato estructurado de agenda no se envíe al modelo como si fuera un teléfono redactado.

Gemini ya proponía entidades y una redacción candidata, pero esa redacción estaba limitada por un resultado de agenda que siempre provenía de la misma consulta diaria. No podía ampliar la ventana ni resolver por sí sola la falta de datos.

## Arquitectura y operaciones

- **Catálogo y equipo:** el caso de uso comparte el catálogo autorizado por barbería. Puede mostrar precios, servicios del barbero y barberos que realizan un servicio. Una solicitud explícita del servicio más económico se resuelve por precio de catálogo, no por un importe propuesto por el modelo.
- **Agenda de solo lectura:** el JSON estricto de Gemini, OpenAI y DeepSeek puede proponer día, rango, semana actual o siguiente, fin de semana, próximas fechas, alternativas o primer cupo. El backend interpreta fechas relativas, preferencias flexibles y condiciones obligatorias. Si falta un servicio para una consulta, puede mostrar un horario de referencia indicando el servicio usado; no lo selecciona para la reserva.
- **Planificador:** `BuscarAgendaChat` traduce el plan de lectura a combinaciones autorizadas de servicio y barbero. `ConsultarDisponibilidad.rango` usa las mismas franjas, bloqueos, anticipación y reglas de duración que la consulta diaria. Si la fecha pedida no tiene cupos, puede mostrar otro barbero el mismo día y fechas posteriores. Una condición obligatoria, como «solo ese día» o «solo con ese barbero», no se relaja. Las alternativas se identifican claramente; nunca se presentan como el horario originalmente pedido.
- **Memoria y reserva:** las opciones de una consulta se conservan por separado como referencias de agenda, después de enviarlas. No sustituyen una propuesta de reserva pendiente. Si el cliente elige un horario se comprueba otra vez; la mutación sigue exigiendo confirmación explícita de una propuesta definitiva y los casos de uso de reservas vuelven a comprobar disponibilidad. Las consultas de citas usan la identidad resuelta por WhatsApp y solo devuelven las citas del propio cliente.
- **Redacción:** el modelo puede redactar el encuadre de un resultado; el servidor inserta únicamente horarios, nombres y datos verificados. El validador excluye afirmaciones no respaldadas. Una lectura no da al modelo permisos para ejecutar métodos, SQL o acceder a Prisma. No hay un bucle de herramientas ni se necesita una segunda llamada para esta agenda.

`WHATSAPP_HORIZONTE_AGENDA_DIAS` configura la anchura máxima de la búsqueda: **7 días por defecto, de 1 a 14**. Puede empezar en una fecha futura dentro de los próximos 90 días. Se muestran hasta tres opciones; en búsquedas de varios días se prioriza variedad de fechas. Una fase consulta hasta 16 barberos autorizados, con cuatro combinaciones en paralelo. Si la búsqueda supera esa cobertura, el texto lo indica y no presenta el resultado como exhaustivo. No se cachea disponibilidad.

## Pruebas, consumo y latencia

Las pruebas automatizadas cubren cualquier fecha, un día sin cupos, otro barbero el mismo día, los próximos siete días, próxima semana, una fecha obligatoria, datos completos en un solo mensaje, cambio de barbero con fecha y servicio intactos, primera cita, consulta sin intención de reservar, rechazo y confirmación posterior. Comprueban que las preguntas abiertas no vuelvan a pedir una fecha y que una consulta de agenda no cree ni confirme citas. También se comprueba la equivalencia del rango con el cálculo diario, incluidos bloqueos y días sin atención.

Ensayo PostgreSQL local con datos ficticios: 120 lecturas alternadas por método del mismo barbero y siete días; resultados idénticos en el calentamiento. Los tiempos incluyen el caso de uso y la lectura de PostgreSQL, sin consumo de IA ni red externa.

| Método | Sentencias SQL por búsqueda | p50 | p95 | p99 |
|---|---:|---:|---:|---:|
| Siete consultas diarias del caso de uso | 49 | 15,11 ms | 22,84 ms | 23,58 ms |
| Una consulta por rango | 7 | 3,33 ms | 5,43 ms | 6,00 ms |

El registro de consultas de Prisma midió 49 frente a 7 sentencias SQL, incluidas las lecturas de relaciones. A nivel de cliente Prisma son 28 frente a 4 operaciones.

La telemetría separa `agenda` de la espera del proveedor; PostgreSQL se sigue midiendo dentro de la operación. Se conserva una sola llamada de interpretación por turno natural, con los mismos cupos de cliente y barbería. La confirmación explícita se procesa localmente. Los tiempos anteriores no representan latencia extremo a extremo en Railway ni consumo facturado.

La [prueba optativa de Gemini real](tests/integracion/gemini-conversacion-ficticia.test.ts) incluye agenda ficticia con dos barberos y un miércoles cerrado para el primero. Registra llamadas, tokens informados y latencia HTTP sin enviar WhatsApp ni abrir la base del negocio. No se ejecutó contra Gemini: no había una credencial de prueba autorizada disponible localmente (`BARBERHUB_TEST_GEMINI_API_KEY`).
