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
