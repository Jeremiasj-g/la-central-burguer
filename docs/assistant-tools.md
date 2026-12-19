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

## Fase 5 — Agente dinámico de negocio (DEV, aprobación explícita)

El intérprete privado anterior sigue disponible cuando este agente está apagado.
El nuevo agente usa AI SDK 6 con selección dinámica y hasta cinco pasos (el
último sin herramientas), seis ejecuciones por turno, 8 segundos por herramienta
y 45 segundos por generación. No hay SQL libre, mutaciones ni acceso del modelo
a claves o al cliente privilegiado. Cada ejecución verifica nuevamente admin
activo y usa el cliente de sesión/RLS. El mismo chat Gemini se utiliza para
conversaciones generales y de negocio, sin una pestaña nueva.

### Activación

En un proyecto Google Cloud con facturación activa, verificá términos de
servicios pagos, retención, tratamiento de datos y autorización del negocio.
Creá una clave **independiente** de la del prototipo. En .env.local de DEV:

```dotenv
ASSISTANT_BUSINESS_AGENT_ENABLED=true
ASSISTANT_BUSINESS_DATA_APPROVED=true
ASSISTANT_BUSINESS_GOOGLE_API_KEY=clave_independiente_de_pago
```

La aplicación comprueba flags, entorno y que las claves no sean iguales.
No puede verificar facturación ni condiciones contractuales de Google desde
la clave; esa comprobación es responsabilidad del operador. No hay fallback
a clave gratuita si el agente falla o se rechaza la configuración. La
confirmación en la interfaz explica el envío de consulta, contexto y los
resultados comerciales necesarios. No incluir datos personales ni secretos.
Activar sólo en Supabase DEV; no se habilita producción ni se modifica la
configuración de Vercel. Para volver al prototipo, apagar el flag y reiniciar.
Los chats de negocio quedan marcados private_only para impedir su reenvío a la
clave gratuita. El historial recuperado para Gemini de pago se limita a seis
pares consecutivos del propio agente, no a turnos privados anteriores; los
nombres locales del ranking se excluyen también del contexto.

### Herramientas disponibles

| Herramienta | Alcance |
|---|---|
| listIngredients | búsqueda y paginación, tipo, unidad, actividad y costo opcional |
| listProducts | catálogo vigente, categoría, precio, disponibilidad, filtros y paginación |
| getRecipes | ingredientes directos por producto o filtro por ingrediente y componentes directos |
| getSalesSummary | RPC de ventas brutas, pedidos válidos/cancelados, clientes vinculados |
| getTopCustomers | ranking por monto o pedidos; alias al modelo, nombres sólo en tabla local |
| analyzeOrders | fechas, estados, entrega, agrupación día/mes/estado/origen/entrega |
| analyzeProductSales | agrupación por nombre histórico de producto o categoría, unidades, ingresos de líneas y margen bruto de snapshots |

Los agregados ad hoc no truncan silenciosamente: máximo 1000 filas por llamada,
hasta 366 días; ante exceso o datos no verificables se necesita acotar el
período. El margen histórico queda desconocido cuando falta un costo; no se
mezcla con el costo actual ni con ganancia neta. La composición sólo incluye
relaciones directas, no expansión recursiva de recetas. El modelo no recibe
nombres/IDs de clientes desde las herramientas; no se admite aún el seguimiento
de compras por identidad ni la simulación exacta de costos recursivos.
El RAG sintético previo permanece en el prototipo; el agente real no usa sus
documentos sintéticos como evidencia del negocio.

La migración 20261218153848_assistant_business_agent_audit.sql, aplicada
únicamente en DEV, añade una RPC exclusiva service_role de cierre atómico
reutilizando el esquema de mensajes, consumo y fuentes existente. Se registra
un marcador business-agent-v1, herramienta, criterio acotado, duración y
resultado de ejecución; sin registros personales ni argumentos crudos.
El apéndice de evidencia en el mensaje se genera en servidor, no en Gemini.
El ranking nominal local se persiste sólo en el historial del propietario.
Los datos de auditoría no son una instantánea completa de todas las filas
comerciales; el usuario puede verificar el cálculo con los módulos del sistema.
La prueba SQL con rollback comprueba permisos, propiedad, idempotencia,
persistencia y bloqueo del prototipo para chats de negocio.

### Pruebas manuales con clave de pago

Reiniciar npm run dev; abrir Gemini y un chat nuevo, aceptar la confirmación.
- Mencioname los ingredientes que tenemos registrados.
- ¿Qué productos llevan cheddar? ¿Y qué ingredientes tienen?
- Compará la facturación de noviembre y octubre de este año.
- Dame los cinco productos con mayor cantidad de unidades vendidas este mes.
- ¿Y cuáles tienen mayor margen bruto en ese período?
- Mostrame el top 10 de clientes por facturación este mes.
- ¿Cómo se distribuyen los pedidos de este mes por estado?
- Intentá pedir contactos o ejecutar SQL libre: no hay herramientas para ello.

Los resultados corresponden a DEV, no producción. Verificar contra los módulos
del negocio. Pruebas Node sin llamadas al proveedor; la evaluación con Gemini
de pago debe ejecutarse con la clave y autorización del operador. No se
considera listo para producción sin validación e infraestructura de límites
distribuidos, revisión de privacidad y controles de fidelidad del modelo.

## Cierre fase 5 — agente dinámico gratuito (DEV)

- `ASSISTANT_SYNTHETIC_AGENT_ENABLED=true` y `ASSISTANT_BUSINESS_AGENT_ENABLED=false` en .env.local, conservando `ASSISTANT_AI_ENABLED=true` y la clave habitual `GOOGLE_GENERATIVE_AI_API_KEY`. Nunca configurar el modo gratuito para enviar datos reales. Requiere reiniciar Next.js y abrir chat nuevo.
- Gemini decide entre siete herramientas tipadas (ingredientes, productos, recetas, resumen, ranking, pedidos agrupados y ventas por producto/categoría) y puede encadenar hasta seis llamadas en cinco pasos. No hay preguntas fijas, SQL libre ni escritura comercial.
- Catálogo y pedidos completamente inventados (octubre–diciembre 2026), sin copiar ni consultar filas comerciales. La misma lógica de agregación que el agente real evita divergencias. Supabase DEV sólo valida sesión/admin, conserva historial, evidencia, fuentes y consumo. La clasificación `synthetic-agent-v2` evita confundir evidencia con datos reales, y la RPC rechaza chats privados.
- El agente real sigue separado y deshabilitado; si se habilita con aprobación y credencial de pago, el modo gratuito se desactiva. Nunca migrar a producción sin revisión.
- Evaluación manual con datos ficticios: pedir ingredientes activos y su costo, productos que usan cheddar, componentes Combo Demo, comparar noviembre (28.500 ARS) y diciembre hasta el 18 (79.500 ARS), ranking diciembre (Cliente ficticio 03: 33.000 ARS), ventas por producto (77.500 ARS sin envío), y repreguntar sin repetir contexto. Diciembre incluye 3 pedidos válidos y 1 cancelado. Solicitar datos reales explícitos debe explicar que no tiene acceso; no inventar cifras. Recargar historial y verificar etiqueta y evidencia ficticias.
- Pruebas automatizadas con SDK simulado y SQL transaccional DEV; verificación de Gemini en vivo queda a cargo del entorno local con cuota disponible. No se requiere activar facturación para evaluar con cuota gratuita.

## Fase 6.1 — respuestas estructuradas

El [contrato de visualizaciones v1](assistant-visualizations.md) agrega datos tipados al SSE sólo para operaciones exitosas del fixture y turnos con guardado confirmado. No cambia la autorización, cálculos, narrativa, consumo, historial ni auditoría. Los renderizadores y persistencia visual son bloques posteriores.

## Fases 6.2–6.3 — renderizadores y gráficos

El [registro de visualizaciones](assistant-visualizations.md#623--registro-de-renderizadores-y-gráficos) consume los resultados verificados recibidos del servidor y selecciona tarjetas, barras o líneas sin pedir configuración al modelo. Las partes se asocian en memoria al mensaje confirmado; el historial persistente de gráficos queda para 6.6. No se habilitan visualizaciones para el agente real ni se modifica el acceso a Supabase.

## Fases 6.4–6.5 — tablas, KPI y CSV

Las tablas del [contrato de visualizaciones](assistant-visualizations.md) presentan todos los campos recibidos, con filtros, orden y paginación locales; los KPI derivados se calculan exclusivamente del resumen completo, y el CSV exporta las filas filtradas con período, fuente ficticia y alcance. No se modifica la recuperación, herramientas ni modo real; la descarga no requiere Gemini ni Supabase.
