# Central Assistant — fase 3.1 y 3.2

Migración: `20261216145758_assistant_persistence.sql`. No modifica pedidos, ventas, usuarios, roles ni otras tablas de negocio. El primer lote creó la base; el segundo conecta el historial de Gemini en desarrollo con el servicio tipado y agrega el guardado atómico por turno.

## Modelo y seguridad

- Conversaciones privadas por usuario de Supabase Auth. Sólo administradores activos pueden operar su propio historial.
- Mensajes ordenados por posición única dentro de cada conversación. Las partes JSON son el contenido variable del mensaje (texto y, más adelante, resultados estructurados); no duplican entidades relacionales. No almacenar datos comerciales reales en prompts de Gemini.
- Métricas de uso separadas, con una fila por respuesta; sólo un servicio de confianza puede escribirlas. Los tokens desconocidos quedan nulos. No dar acceso a service role desde el cliente.
- Se permite archivar y fijar sin modificar mensajes; la eliminación explícita de conversación o cuenta elimina exclusivamente su historial privado y métricas dependientes.
- Los índices cubren listado activo/archivado por dueño y orden de actividad. El índice único de mensajes cubre su FK y orden. RLS de mensajes y uso hereda el acceso de la conversación.

## Fase 3.2 — servicio y persistencia inicial

- Tipos de DB y dominio, validación Zod, mapper (partes de texto y reconstrucción de turnos) y servicio autenticado separados de los componentes. Se preserva la confirmación de uso de datos sintéticos.
- Migración `20261216152818_assistant_save_turn.sql`: RPC SECURITY INVOKER con RLS. Crea la conversación si corresponde, registra pregunta y respuesta juntas y permite anexar o sustituir el sufijo al editar/regenerar. Bloquea fila de conversación, valida dueño y último mensaje esperado, y reconoce el reintento del mismo turno sin duplicación. No utiliza service role.
- El historial de Gemini se lista a pedido por páginas de 50 (búsqueda local sobre resultados cargados), y los mensajes se cargan al abrir un chat. Las agrupaciones de fechas usan Buenos Aires. Renombrar y eliminar chats reales se confirman contra Supabase; el modo Demo mantiene sus escenarios locales.
- El guardado ocurre al cerrar el stream, incluyendo error o cancelación con texto parcial. Si falla, la interfaz ofrece reintentar exactamente la misma escritura o descartar la copia local. El indicador de carga refleja la consulta real. Al cambiar de sesión se vacía el historial privado local.
- Limitación intencional: todavía no se persiste la pregunta antes de comenzar ni se garantiza recuperar un stream abandonado al cerrar la pestaña. El contexto sigue partiendo del cliente y el resultado guardado es un historial privado, no una fuente de auditoría del proveedor. El siguiente lote debe mover persistencia del streaming y contexto al servidor, registrar uso real, limitar concurrencia y completar búsqueda/paginación y archivado/fijado.

## Siguiente lote

Persistir el inicio del turno y finalizar en servidor con estados de generación/interrupción y recuperación. Reconstruir contexto desde mensajes autorizados, no desde historial arbitrario del cliente. Registrar uso con privilegios mínimos, completar búsqueda en servidor, paginación estable y fijar/archivar. Mantener Gemini local y para datos sintéticos.

## Verificación

Ejecutar la migración en una base de desarrollo, luego el script `supabase/tests/assistant_persistence.sql` en SQL Editor como postgres. El script usa una transacción con rollback y no cambia roles ni cuentas existentes. Comprueba aislamiento por dueño, permisos de no administrador y anónimo, integridad y eliminación de dependientes. Para verificación integral se requieren dos cuentas admin activas y pruebas reales desde la aplicación. El script `supabase/tests/assistant_save_turn.sql` comprueba guardado, idempotencia, rechazo de versión obsoleta, rollback ante fallo, edición y permisos. Las pruebas del mapper, esquemas y servicio se ejecutan con `npm run test:asistente`.

## Reversión

Antes de que haya historial real, retirar la funcionalidad y, en una migración de reversión independiente, retirar primero la RPC assistant_save_turn, luego eliminar assistant_usage, assistant_messages y assistant_conversations; posteriormente eliminar las tres funciones privadas específicas. No ejecutar esa reversión si hay historial que se necesite conservar; respaldarlo y confirmar alcance primero.

## Fase 3.3 — streaming persistente y contexto recuperado
Migración: `20261216161240_assistant_streaming.sql`.
- El cliente envía únicamente la pregunta validada, confirmación sintética, IDs y versión/posición de conversación. No envía historial ni escritura final.
- `assistant_begin_turn` crea o bloquea la conversación y registra pregunta y respuesta pendiente en una transacción. Reconstruye hasta seis turnos completos previos al punto de edición, truncando cada respuesta a 12.000 caracteres. Excluye turnos fallidos, interrumpidos o pendientes. Los turnos se recuperan bajo RLS.
- La ruta Next.js usa AI SDK para emitir texto incremental y conserva el acumulado en memoria; `assistant_finish_turn` confirma el estado y las partes una sola vez (reintento idempotente si falla el transporte). El evento final se emite después de confirmar Supabase. No hay escritura por token.
- La interrupción aborta la generación y trata de conservar el parcial; Next.js `after` mantiene la tarea de cierre cuando el entorno lo permite. Una caída abrupta del proceso puede dejar el turno pendiente sin texto. A los 90 segundos se permite regenerar el turno pendiente, sin añadir mensajes sobre él. No es reanudación de streams ni recuperación garantizada.
- El hook consulta la versión canónica al finalizar. Si no logra verificar el estado, ofrece consultar el guardado sin repetir Gemini; descartar la copia local no elimina datos de la base.
- RLS y RPC SECURITY INVOKER preservan los límites por propietario/admin, sin claves privilegiadas. El historial sigue siendo editable por su propietario mediante sus permisos de datos; no constituye evidencia inmutable de la respuesta del proveedor. La RPC anterior se retira para el cliente autenticado.
- Reversión no destructiva: desplegar cliente anterior junto con migración que restablezca EXECUTE de assistant_save_turn a authenticated y retire ambas RPC nuevas; tratar los pendientes explícitamente antes de volver al flujo anterior. No borrar historial.
- QA: `supabase/tests/assistant_streaming.sql` (rollback) comprueba inicio, cierre, contexto, edición, concurrencia lógica, cierre obsoleto y permisos. El test SQL de fase 3.2 requiere su versión anterior de esquema. Gemini permanece habilitado sólo en desarrollo y para datos ficticios.

## Observabilidad del proveedor y reintentos acotados
Migración: `20261216163313_assistant_diagnostics.sql`.
- El servicio server-only de generación clasifica errores del SDK (HTTP, estado RPC de Google, errores de validación/JSON, conexión, cancelación y timeout) y motivos de finalización. No registra el mensaje crudo del proveedor: puede contener prompts, URLs, claves o datos personales.
- Por turno se guarda `metadata.diagnostics` (versión, modelo, cantidad de pares de contexto, latencia total y al primer texto, código terminal y hasta dos intentos con latencias, códigos y tokens cuando el proveedor los informa). El mismo resumen estructurado se escribe en la consola del servidor con el ID de respuesta. No se modifica `assistant_usage`: las métricas confiables de consumo quedan para su etapa de implementación.
- Sólo se reintenta una vez ante errores transitorios explícitos (408/500/502/503/504 o errores de red reconocidos), antes de emitir texto, con espera de 500 ms y dentro del presupuesto compartido de 45 segundos. No se reintenta 429/cuota, errores de permisos, modelo, formatos, filtros, interrupciones ni respuestas parciales. El SDK mantiene maxRetries=0 para que no haya reintentos ocultos.
- La RPC nueva `assistant_finish_turn_diagnostic` confirma diagnóstico y respuesta atómicamente con RLS y control de versión. La RPC anterior sigue disponible para compatibilidad; no se alteran registros previos. Reversión: volver a la ruta anterior y retirar únicamente la nueva RPC, sin borrar diagnósticos históricos. Los metadatos son privados y editables por el propietario, no un registro de facturación ni auditoría inmutable.
- QA: `npm run test:asistente` y `supabase/tests/assistant_diagnostics.sql` (transacción reversible). El diagnóstico de la incidencia real requiere repetir la consulta desde el entorno local con Gemini habilitado.

## Fase 3.4 — búsqueda y paginación del historial

Migración: `20261217132206_assistant_history_search.sql`.
- RPC `assistant_list_conversations` de sólo lectura (SECURITY INVOKER, RLS vigente y EXECUTE exclusivo para authenticated). Filtra por dueño autenticado, únicamente chats activos y título literal, sin distinguir mayúsculas y los acentos habituales del español. El filtro está limitado a 160 caracteres; porcentajes y guiones bajos no son comodines. No consulta mensajes ni llama a Gemini.
- Paginación por cursor (fijado, fecha de actividad, UUID), de 50 resultados más uno de comprobación. Reutiliza el índice de historial activo; no hay OFFSET, ni conteo total ni índice nuevo. Los cambios de actividad realizados desde otra sesión pueden trasladar conversaciones entre páginas: recargar el listado vuelve a obtener su estado actual.
- El hook espera 250 ms al escribir, cancela búsquedas anteriores, descarta respuestas obsoletas y reinicia el cursor ante búsqueda, cambios confirmados o cambio de sesión. Se preservan grupos de fecha de Buenos Aires, sección Fijados si existen y escenarios Demo (filtrados localmente).
- QA: `supabase/tests/assistant_history.sql` usa datos sintéticos en transacción con rollback: 53 coincidencias, cursor con empates, orden fijado, archivados excluidos, búsqueda literal y acentuada, permisos y límites. `tests/asistente/history.test.cjs` comprueba el contrato RPC, fechas precisas y estados de error/vacío.
- Alcance: no busca por contenido de mensajes; las acciones fijar/archivar/restaurar siguen pendientes. La búsqueda substring no necesita un índice adicional en este volumen; medir antes de incorporar uno.
- Reversión: volver al servicio anterior y retirar en una migración `public.assistant_list_conversations(uuid,text,boolean,timestamptz,uuid)`, sin modificar conversaciones ni mensajes.

## Fase 3.5 — acciones del historial y consumo

Migración: `20261217142647_assistant_history_actions_usage.sql`.
- `assistant_list_history` conserva búsqueda literal y cursor por fijado/fecha/UUID, con listado separado de activos y archivados; la RPC activa antigua queda disponible por compatibilidad. `assistant_manage_conversation` valida sesión, propietario, RLS y acción explícita, bloquea la fila y confirma antes de actualizar la interfaz. Archivar conserva mensajes y uso, quita el fijado y bloquea generación; se puede consultar en modo sólo lectura y restaurar. Renombrar admite hasta 160 caracteres; eliminar exige confirmación y elimina exclusivamente el historial y uso pertenecientes al chat. No se archiva/elimina un turno pendiente reciente.
- El SDK recupera los tokens disponibles del proveedor en finish-step/finish. La ruta local usa un cliente de servicio independiente, creado únicamente desde SUPABASE_SECRET_KEY o SUPABASE_SERVICE_ROLE_KEY, para ejecutar `assistant_finish_turn_usage`. Sin clave privada no inicia la generación; nunca enviarla al navegador. Se conserva la comprobación de acceso admin y el inicio/contexto con la sesión del usuario. La RPC de cierre valida propietario, versión y diagnóstico; el cierre y la fila de uso se confirman atómicamente con la misma transacción y reintentos idempotentes. EXECUTE exclusivo para service_role; los usuarios no pueden escribir métricas. La RPC anterior sigue disponible para compatibilidad.
- Uso por respuesta: modelo, tokens de entrada/salida (suma de intentos sólo cuando todos tienen dato; NULL cuando se desconoce), duración total en ms incluyendo reintentos, y estado final. No se estima consumo ni se hace backfill desde diagnósticos editables. La FK existente elimina las métricas de respuestas eliminadas/regeneradas; no es un libro mayor de facturación ni un total histórico de cuotas. La caída del servidor antes del cierre puede dejar pendiente sin métrica. Demo sigue sin consumo.
- QA: `supabase/tests/assistant_history_actions_usage.sql` (transacción con rollback), pruebas del servicio y generación `npm run test:asistente`. Para prueba funcional: fijar/desfijar, renombrar, archivar, consultar/restaurar, eliminar un chat ficticio; generar respuesta y verificar su fila en assistant_usage. No cambiar datos de negocio.
- Reversión: restaurar código anterior, retirar funciones nuevas en migración separada y restablecer la función diagnóstica original; conservar las métricas existentes.

## Fase 3 — cierre técnico de implementación (17/12/2026)

Las secciones anteriores son una bitácora histórica; para el comportamiento vigente prevalecen las últimas migraciones y el código actual. Las seis migraciones assistant están instaladas en central-burguer-dev, con RLS habilitado en las tres tablas. Sin cambios en producción.

### Evidencia de validación

- 47/47 pruebas de asistente, incluyendo ocho nuevas pruebas de integración de la ruta HTTP con adaptadores de Supabase y Google simulados: autenticación, autorización, cuerpo estricto, clave de servicio, conflicto, SSE/contexto/consumo, fallo de persistencia y bloqueo de producción.
- Typecheck y ESLint del módulo, ruta y tests sin errores en el conjunto de archivos del asistente disponible para QA.
- SQL contra desarrollo con transacción y rollback: streaming (contexto, concurrencia, reintento, edición y permisos); historial (RPC vigente assistant_list_history, búsqueda literal y paginación); acciones y consumo (assistant_history_actions_usage: OK, seguridad de la métrica, idempotencia, archivado/restauración y borrado en cascada).
- El catálogo confirma las seis migraciones, RLS en las tres tablas y una sola cuenta admin activa. El registro assistant_usage no contiene filas al momento de la consulta; las pruebas sintéticas con rollback no representan consumo real de Gemini.

### Aceptación final en un clon completo

La implementación de los nueve bloques funcionales de fase 3 está terminada; queda confirmar la validación integral de extremo a extremo. La copia de trabajo de QA no contiene el proyecto completo: no acredita el build ni las suites de otros módulos. Ejecutar en el clon completo, con configuración local de desarrollo:

```sh
git switch feature/asistente-ai
git pull --ff-only
npm ci
npm run typecheck
npm run lint
npm run test:asistente
npm test
npm run build
```

Luego iniciar el modo desarrollo. Usar datos exclusivamente ficticios: crear chat, recargar, continuar el contexto desde otra sesión del mismo administrador, buscar, fijar/desfijar, renombrar, archivar/restaurar y eliminar; cancelar una generación y regenerar. Confirmar en desarrollo una fila de assistant_usage antes de borrar la conversación. Comprobar aislamiento entre dos admins activos cuando exista una segunda cuenta de QA. No modificar cuentas reales para simular la prueba. No desplegar Gemini ni incorporar datos del negocio hasta la siguiente fase y una revisión de seguridad.
