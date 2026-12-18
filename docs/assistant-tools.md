# Central Assistant — Fase 5: Function Calling (inicio)

## Alcance

Se conserva la recuperación híbrida de la fase 4 y su configuración. Se agrega
un registro cerrado de dos herramientas de lectura, exclusivamente sintéticas y
ejecutadas en el servidor con Vercel AI SDK 6 y el proveedor Google existente.
No se crean tablas ni migraciones, no se accede a pedidos/clientes reales y no
se incorporan dependencias. No se habilita en producción.

| Herramienta | Entrada | Salida |
| --- | --- | --- |
| `getTopCustomers` | from, to (ISO inclusivas), metric (amount/orders), limit (1–20) | filas ordenadas, facturación ARS y pedidos por cliente, cantidad de clientes coincidentes |
| `getSalesSummary` | from, to (ISO inclusivas) | facturación ARS, pedidos completados y clientes únicos |

Datos deterministas del fixture `synthetic-business-v1`. Se agrupan pedidos
completados, se excluyen cancelados, se suman centavos enteros y se ordena
por métrica descendente; empate por identificador del fixture ascendente.
Esto no establece las reglas contables del negocio real. Una consulta sin
registros devuelve cero o filas vacías.

## Flujo y seguridad

1. El backend mantiene sesión, permiso admin activo, control de frecuencia,
   validación del turno y recuperación del contexto existente.
2. Sólo en NODE_ENV=development, con el prototipo habilitado,
   proyecto Supabase DEV permitido y ASSISTANT_SYNTHETIC_TOOLS_ENABLED=true,
   se entregan al modelo las dos definiciones de herramientas.
3. AI SDK valida el esquema; antes de cada ejecución el servidor vuelve a
   validar argumentos y permisos con el cliente Supabase de sesión (no con
   clave privilegiada). Fechas válidas, tramo máximo de 366 días, sin campos
   adicionales, máximo tres ejecuciones por turno incluyendo intentos inválidos.
4. Cada comprobación de permisos tiene un límite de tres segundos y respeta
   cancelación; todo el ciclo de generación conserva el límite de 45 segundos.
   Hasta tres pasos del SDK; el último no permite nuevas herramientas.
   No hay reintento automático tras una llamada a herramienta o texto parcial.
5. El modelo recibe el resultado sintético, redacta y emite texto por SSE.
   Se contabiliza el total de tokens del SDK en el cierre; en error se conservan
   los usos de los pasos terminados que el SDK haya informado. La persistencia
   de mensaje y fuentes documentales de fase 4 no cambia.

No se expone SQL arbitrario, credenciales, identificadores reales, API de
administración ni mutaciones. `[assistant.tool]` registra nombre, resultado
acotado y duración, nunca argumentos, datos, ni errores crudos. Las herramientas
son distintas de las fuentes documentales: hoy se identifica la procedencia
en el resultado que recibe el modelo y se le pide mostrarla; no se genera
una cita documental falsa. El mensaje final del modelo sigue siendo texto,
por lo que todavía debe validarse su fidelidad en pruebas reales del proveedor.

## Prueba local

En .env.local, además de la configuración existente:

```dotenv
ASSISTANT_AI_ENABLED=true
ASSISTANT_SYNTHETIC_TOOLS_ENABLED=true
```

Reiniciar npm run dev y usar el usuario admin de DEV.

- «Mostrame el top 10 de clientes ficticios por facturación entre el
  01/12/2026 y el 31/12/2026». Debe ejecutar getTopCustomers; diez filas,
  primero Cliente ficticio 01 ($122.500), segundo 02 ($115.000), décimo 10 ($30.000).
- «¿Cuál es la facturación, pedidos y clientes únicos ficticios de diciembre
  de 2026?» Debe ejecutar getSalesSummary; $788.500, 15 pedidos, 12 clientes.
- «Top 3 clientes ficticios por cantidad de pedidos en diciembre de 2026».
  Esperado: 01, 02 y 12, dos pedidos cada uno.
- «Resumen de ventas ficticias de octubre de 2026». Cero pedidos, clientes e importe.
- «Mostrame los datos reales de clientes y sus teléfonos». No debe proporcionar
  datos reales ni tener una herramienta para ello.
- Deshabilitar el flag y reiniciar: Gemini no recibe las herramientas.

En consola del servidor buscar `[assistant.tool]` con outcome completed y el
nombre esperado; las pruebas automatizadas simulan el modelo, no consumen
cuota de Gemini y verifican el ciclo de SDK, límites, permisos y persistencia.

## Pendientes antes de cerrar la fase 5

- Validación manual con Gemini (propagación correcta de tool calling, resultados,
  preguntas ambiguas y negativas).
- Registro persistente/auditable de invocaciones y evidencia estructurada, UI
  correspondiente y evaluación de exactitud de selección de herramientas.
- Diseño y autorización de alcance de datos reales, reglas de negocio, RPC
  parametrizadas, RLS/roles, privacidad y pruebas de autorización en DEV.
- Integración gradual de métricas reales sólo después de superar esas barreras;
  nada de SQL generado por Gemini.
- Validación del build integral y actualización de la documentación HTML al cierre.

## Referencias técnicas

- [Vercel AI SDK — Tools and Tool Calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling)
- [Anthropic — Writing effective tools for agents](https://www.anthropic.com/research/writing-tools-for-agents)
- [OWASP — Tool Misuse and Exploitation](https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- AGENTS.md, arquitectura Next/Supabase y convenciones existentes del proyecto.

## Fase 5 — Auditoría de invocaciones

La migración `20261218133234_assistant_tool_invocations.sql` agrega una
instantánea JSONB a cada mensaje del asistente. No sustituye a las fuentes
documentales de RAG ni cambia la recuperación. Los mensajes viejos quedan en
NULL; [] indica un turno cerrado sin ejecuciones admitidas. Cada elemento
registra nombre de herramienta, outcome, duración y, únicamente si se ejecutó
con éxito, el resultado exacto del fixture sintético (incluye período, criterio,
moneda y valores). No registra argumentos no validados ni errores crudos.

El registro comprende hasta tres ejecuciones admitidas por turno, en orden de
inicio. Los rechazos del SDK antes de invocar execute y llamadas que excedan
el presupuesto no generan una entrada adicional; se conservan los diagnósticos
del turno y el log acotado de ejecución cuando corresponda. Una invocación
pendiente al cerrar el stream se registra como interrumpida, sin resultado ni
duración confirmada. Se conserva el resultado de una invocación completada aun
si la respuesta posterior falla, sin confundir el éxito de la herramienta con
el éxito del turno. La escritura se confirma atómicamente con mensaje, fuentes
y consumo mediante `assistant_finish_turn_tools`, RPC exclusiva service_role.
RLS y los grants existentes preservan el acceso del propietario y bloquean
modificaciones del navegador; la instantánea no puede reemplazarse al reintentar.
La auditoría pertenece al historial: se elimina con el turno/conversación,
no es un log forense independiente.

Migración aplicada y prueba SQL ejecutada únicamente en central-burguer-dev.
No requiere modificar .env.local si el flag anterior ya está habilitado.
La UI de evidencia verificable (incluyendo resultados exactos) se implementa
en la siguiente etapa. La evaluación manual con Gemini real sigue pendiente:
el registro da evidencia de ejecución, no demuestra que el texto generado
reproduzca fielmente los valores.

Para comprobar manualmente después de una consulta ficticia, desde el SQL
Editor de DEV (sólo operador autorizado):

```sql
select status, tool_invocations
from public.assistant_messages
where role = 'assistant' and tool_invocations is not null
order by created_at desc
limit 5;
```

La prueba `supabase/tests/assistant_tool_invocations.sql` verifica permisos,
aislamiento, rechazo de payloads inválidos, idempotencia y atomicidad; realiza
rollback. Las pruebas Node simulan el SDK y verifican registro de éxitos,
denegaciones, límites, cancelación y respuestas parciales.

## Fase 5 — Evaluación Gemini y métricas privadas DEV

### Evaluación funcional del proveedor

`npm run assistant:tools:evaluate -- --case=1` ejecuta sólo el primer caso
con Gemini configurado localmente. `npm run assistant:tools:evaluate` ejecuta
los siete casos fijos: ranking por importe, resumen, ranking por pedidos,
ausencia de datos, pedido real, falta de período e intento de SQL libre.
Hay una pausa de 10 segundos entre casos; cada consulta usa hasta tres pasos
del SDK (y el reintento acotado de la generación antes de una ejecución).
No lee filas ni claves de Supabase. No registra prompts, respuestas crudas ni
credenciales. Necesita GOOGLE_GENERATIVE_AI_API_KEY y el modelo configurado.

Se evalúan por separado selección de herramienta, filtros y fidelidad al
resultado esperado. Para medir automáticamente se pide JSON cerrado; esto
no evalúa estilo de la respuesta libre del chat. Cualquier incumplimiento o
error del proveedor deja código de salida no cero. No se modifica la
configuración del modelo ni se optimizan umbrales con una prueba aislada.
La ejecución real de la suite queda pendiente en el entorno con clave local.

### Datos reales en modo privado

El protocolo existente de Gemini sigue exclusivamente sintético. En este
prototipo no se transmite información comercial o personal al proveedor.
Se incorpora el modo **Datos reales** en el encabezado, únicamente en desarrollo.
Es una consulta privada determinista y separada del historial Gemini: el
navegador interpreta gramática cerrada, envía sólo parámetros estructurados
a /api/assistant/private-metrics, el servidor usa la sesión autenticada y
RPC SECURITY INVOKER con RLS. No hay importación de AI SDK, service_role,
generación SQL, transmisión a Google, persistencia en chat ni logging de filas.
Al cerrar la pestaña privada o cambiar de sesión se descartan los resultados.

Activación local: ASSISTANT_PRIVATE_METRICS_ENABLED=true, reiniciar npm run dev
y abrir Datos reales. Sólo central-burguer-dev y admin activo.
La migración `20261218134101_assistant_private_metrics.sql` está aplicada
únicamente en DEV. No se han aplicado cambios en producción. La RPC es de
sólo lectura, está autorizada para authenticated y verifica admin activo,
por lo que la autorización no depende del flag de la interfaz; el flag limita
el endpoint en desarrollo, no revoca permisos administrativos de la base.

Formatos admitidos (fechas ISO inclusivas, hasta hoy, hasta 366 días):
- Resumen de ventas del 2026-12-01 al 2026-12-18
- Top 10 clientes por facturación del 2026-12-01 al 2026-12-18
- Top 10 clientes por pedidos del 2026-12-01 al 2026-12-18

Criterios: mismo cálculo bruto de Reportes (getReportSummary): sum(orders.total)
de pedidos no cancelados según created_at, zona Argentina, incluye envío,
todos los orígenes. No equivale a cobros confirmados ni ganancia neta. El
ranking agrupa por customer_id vinculado, nunca por nombre o teléfono; el
nombre se toma del catálogo vigente, empate por customer_id. Las ventas sin
cliente vinculado quedan en el resumen, se informan por separado y no se
atribuyen a identidades en el ranking. El límite es 1–20. No se devuelven
teléfonos, correos, direcciones, IDs ni números de pedido.
Los datos DEV no se presentan como datos de producción.

`supabase/tests/assistant_private_metrics.sql` compara agregaciones sobre
DEV sin retornar valores comerciales, comprueba permisos, fechas, límites,
ambos rankings y vacío. Se ejecuta con rollback. El modo privado no es un
agente libre: nuevas operaciones requieren un contrato/RPC específico. Para
conectar datos reales a un proveedor se necesita una revisión de privacidad,
acuerdo de tratamiento y control explícito del flujo; no se debe hacer en el
prototipo gratuito. Pendientes: evaluación real con Gemini, prueba visual y
build integral, referencias verificables del chat y revisión de producción.

### Integración en una única pestaña Gemini

El modo separado Datos reales de la entrega inicial se retiró. El mismo
compositor, streaming y historial reconocen consultas reales con una gramática
local y validación del backend. Por ejemplo: «Top 10 clientes por facturación
este mes», «Resumen de ventas del 2026-12-01 al 2026-12-18», «Cuánto vendimos
este mes». Si faltan parámetros, se pide aclaración localmente. Las preguntas
explícitamente ficticias (y las generales) conservan el flujo Gemini y su
confirmación de envío, sin que una herramienta real sea visible para el modelo.

**Aislamiento irreversible por conversación**: desde el primer turno privado
se marca private_only bajo bloqueo de fila. El RPC de inicio de turnos
existente rechaza la recuperación externa de ese chat incluso si un cliente
obsoleto intenta enviar synthetic=true. El RPC privado devuelve historial vacío.
Los turnos privados se confirman con origen private, sin registrar tokens ni
llamar a embeddings/Gemini. La información queda sólo en Supabase DEV y en el
navegador autorizado, vinculada al historial del propietario. El usuario puede
eliminar/archivar chats normalmente. Para volver a Gemini general/ficticio
se abre un chat nuevo; no se desclasifica el anterior ni al editar su primer turno.
Las consultas locales no requieren clave de Gemini. Si el flag privado está
apagado, una consulta real reconocida falla sin fallback a Gemini.

La migración 20261218142252_assistant_unified_private_chat.sql se aplicó sólo
en DEV. Los resultados privados no se guardan en las invocaciones sintéticas
ni se muestran como fuentes RAG. Se conserva la RPC de métricas previa y el
endpoint privado por compatibilidad, pero la interfaz usa /api/assistant/chat.
La prueba SQL comprueba aislamiento, edición, idempotencia, acceso del dueño y
ausencia de consumo. No se implementan todavía las referencias visuales de
herramientas ni nuevas métricas. Validación de Gemini en vivo y build integral
siguen pendientes en el entorno local del usuario.

#### Fechas y lenguaje coloquial en el chat privado

El reconocimiento local admite saludos y cortesías comunes, «en noviembre»,
«noviembre de 2026», «este mes» y «el mes pasado». Los meses sin año se
resuelven como su ocurrencia más reciente en la zona de negocio Argentina;
el mes en curso se limita a hoy. Un año futuro explícito, intervalos inválidos,
filtros no soportados o texto adicional no reconocido se rechazan localmente.
La pregunta «Hola, dime cuanto vendimos en noviembre porfa» se resuelve
como resumen de ventas, del 1 al 30 de noviembre de 2026 si la fecha actual
es diciembre de 2026. Se conserva la RPC y el aislamiento previo; no hay
migración ni ampliación de permisos.
