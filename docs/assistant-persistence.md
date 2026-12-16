# Central Assistant — fase 3.1

Migración: `20261216145758_assistant_persistence.sql`. No modifica pedidos, ventas, usuarios, roles ni otras tablas de negocio. La aplicación todavía usa el historial temporal de React; este lote sólo crea la base.

## Modelo y seguridad

- Conversaciones privadas por usuario de Supabase Auth. Sólo administradores activos pueden operar su propio historial.
- Mensajes ordenados por posición única dentro de cada conversación. Las partes JSON son el contenido variable del mensaje (texto y, más adelante, resultados estructurados); no duplican entidades relacionales. No almacenar datos comerciales reales en prompts de Gemini.
- Métricas de uso separadas, con una fila por respuesta; sólo un servicio de confianza puede escribirlas. Los tokens desconocidos quedan nulos. No dar acceso a service role desde el cliente.
- Se permite archivar y fijar sin modificar mensajes; la eliminación explícita de conversación o cuenta elimina exclusivamente su historial privado y métricas dependientes.
- Los índices cubren listado activo/archivado por dueño y orden de actividad. El índice único de mensajes cubre su FK y orden. RLS de mensajes y uso hereda el acceso de la conversación.

## Siguiente lote

Implementar servicio tipado y operaciones atómicas para crear conversaciones, anexar/editar turnos, terminar el streaming (incluida cancelación) y registrar uso con privilegios mínimos. Consultar y paginar el historial desde Supabase con el token de usuario, cargar mensajes bajo demanda y mantener las demostraciones independientes. El cliente no debe proporcionar historial arbitrario al modelo: reconstruirlo en servidor desde los mensajes autorizados, con límites de contexto. Mantener Gemini local y para datos sintéticos.

## Verificación

Ejecutar la migración en una base de desarrollo, luego el script `supabase/tests/assistant_persistence.sql` en SQL Editor como postgres. El script usa una transacción con rollback y no cambia roles ni cuentas existentes. Comprueba aislamiento por dueño, permisos de no administrador y anónimo, integridad y eliminación de dependientes. Para verificación integral se requieren dos cuentas admin activas y pruebas reales desde la aplicación (siguiente lote).

## Reversión

Antes de que haya historial real, retirar la funcionalidad y, en una migración de reversión independiente, eliminar primero assistant_usage, assistant_messages y assistant_conversations; posteriormente eliminar las tres funciones privadas específicas. No ejecutar esa reversión si hay historial que se necesite conservar; respaldarlo y confirmar alcance primero.
