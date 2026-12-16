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
