# Central Assistant — fase 4: conocimiento del sistema

Inicio: 17/12/2026 · Rama `feature/asistente-ai` · Sólo desarrollo.

## Objetivo

Responder preguntas de funcionamiento con evidencia identificable, actualizada y autorizada; diferenciar una explicación de una lectura o cálculo de datos reales. La fase 5 incorporará herramientas autorizadas para consultas, no SQL libre. El prototipo sigue sujeto a la restricción de AGENTS.md: únicamente datos sintéticos para Gemini. El inventario privado se usa para planificar, nunca se incorpora automáticamente al prompt.

## 4.1 · Inventario inicial

Referencias localizadas en el árbol vigente de la rama al cierre de fase 3 (60b2864). Las rutas existen; esto no certifica que toda su documentación coincida con la implementación. Los documentos de versiones de recetas, campañas y cobros fueron revisados como punto de partida; el resto requiere contrastar UI, servicios, RPC y pruebas antes de autorizar su publicación.

| Dominio | Fuente candidata (repositorio, acceso interno) | Preguntas futuras |
|---|---|---|
| Productos / categorías | `src/features/productos/services/productos.service.ts`, `src/app/admin/(panel)/categorias/page.tsx`, `docs/product-price-history.md` | ¿Cómo se organiza el catálogo? ¿Cómo se consulta el historial de precios? |
| Ingredientes / recetas | `src/features/ingredientes/services/ingredientes.service.ts`, `src/features/recetas/utils/recipe-cost.utils.ts`, `docs/recipe-version-history.md` | ¿Cómo se relacionan composición, costos y versiones? |
| Campañas | `src/features/promociones/services/descuentos.service.ts`, `docs/fixed-price-campaigns.md` | ¿Qué ocurre al coincidir campañas? |
| Pedidos / mostrador | `src/features/pedidos/services/pedidos.service.ts`, `src/app/admin/(panel)/venta-mostrador/page.tsx` | ¿Qué estados y canales existen? |
| Cobros | `src/features/payments/services/admin-payments.service.ts`, `docs/unified-payments-rollout.md` | ¿Cómo se diferencia un saldo de un cobro confirmado? |
| Delivery | `src/features/delivery/services/delivery.service.ts` | ¿Qué operaciones admite el módulo de reparto? |
| Reportes / ventas | `src/features/reportes/services/reportes.service.ts`, `src/features/reportes/utils/product-margin.utils.ts`, `docs/VENTAS_MULTICANAL_V2.md` | ¿Cómo se define y verifica cada indicador? |
| Clientes | `src/features/clientes/services/customer-crm.service.ts`, `docs/customer-crm.md` | ¿Qué permite administrar el CRM? |
| Personal | `src/features/personal/services/staff-payroll.service.ts`, `docs/STAFF_PAYROLL_V2.md` | ¿Qué etapas tiene la gestión de personal? |
| Acceso | `src/features/access/services/access.service.ts`, `src/app/admin/(panel)/usuarios/page.tsx` | ¿Qué permisos requiere cada operación? |
| Asistente | `docs/assistant-persistence.md`, `src/app/api/assistant/chat/route.ts` | ¿Qué puede hacer el asistente y qué restricciones mantiene? |

El contenido real de clientes, ventas, personal, credenciales, configuraciones financieras, reglas comerciales internas y documentos sin aprobación queda fuera del proveedor. No leer registros de negocio en esta fase. El inventario no constituye aprobación de exportación.

## 4.2 · Corpus de ensayo y recuperación textual

Archivos en `src/features/asistente/knowledge/`:

- `knowledge.types.ts`: contrato de fragmentos (identidad estable, dominio, título, versión, clasificación sintética, fuente, vocabulario y contenido).
- `synthetic-corpus.server.ts`: seis fragmentos versionados, redactados desde cero para seis dominios de ensayo. Sus créditos, productos, porcentajes y estados son ficticios y no representan el sistema. El corpus se revisa mediante Git.
- `knowledge-retrieval.server.ts`: búsqueda lexical determinista por vocabulario controlado, normalización de acentos y mayúsculas, palabras completas, deduplicación, ranking reproducible y máximo de tres resultados. Si no hay coincidencia devuelve una lista vacía. Nunca consulta Supabase ni llama a Gemini. Los módulos que contienen corpus y recuperación tienen la protección server-only de Next.js.

No se añade ninguna dependencia ni migración. Con seis fragmentos no se justifica una extensión de vectores ni un índice externo. Esta búsqueda no interpreta sinónimos arbitrarios ni semántica; tampoco prueba que una coincidencia sea suficiente para contestar. La comparación con FTS, embeddings y búsqueda híbrida debe hacerse con preguntas de evaluación, no por moda. No importar automáticamente Markdown, código, documentos o archivos enviados por usuarios.

## 4.3 · Arquitectura prevista (todavía no conectada)

1. Sesión y autorización de administrador en el servidor, antes de recuperar cualquier fuente.
2. Consultar el corpus autorizado con pregunta validada y límites de tamaño. Si no hay evidencia suficiente, comunicarlo; no inventar.
3. Seleccionar pocos fragmentos y adjuntarlos delimitados como datos no confiables, jamás como instrucciones del sistema. Mantener el prototipo sólo sintético.
4. Generar respuesta con el AI SDK existente; asociar fuentes a identificadores/versiones realmente recuperados, no aceptar citas inventadas por el modelo. Conservar SSE, cancelación, confirmación de escritura e historial.
5. Mostrar referencias consultables, persistir sólo la metadata validada y comprobar recuperación al recargar. Mantener separados conocimiento estático, memoria conversacional y herramientas de negocio.
6. Medir precisión, abstención, latencia, tokens y seguridad. Evaluar RAG semántico e híbrido; sólo introducir pgvector y un esquema relacional con RLS cuando se justifique y exista un proveedor/corpus aprobado.

No se modificaron la ruta de generación, los prompts ni la interfaz en este primer lote; por eso aún no se esperan respuestas distintas en el chat. Tampoco se habilita producción.

## Etapas y criterios de aceptación

| Etapa | Estado | Criterio |
|---|---|---|
| Inventario y clasificación | Implementado inicialmente | Fuentes candidatas ubicadas, privacidad explícita, validación de reglas reales pendiente de aprobación |
| Corpus sintético versionado | Implementado | Fragmentos identificados, límites válidos, sin información real |
| Recuperación lexical de referencia | Implementada | Pruebas de acentos, límite, ranking, consultas sin coincidencia y origen |
| Integración segura a Gemini y fallback | Pendiente | Prototipo autorizado, contexto sintético acotado, salida sin evidencia clara |
| Referencias verificables y persistencia | Pendiente | Citas sólo de fuentes recuperadas, visibles y recuperables |
| Evaluación, estrategia RAG y cierre | Pendiente | Medir exactitud/cobertura, revisar permisos y regresiones; evaluar almacenamiento y embeddings |

La integración se hará por lotes, sin modificar ventas, pedidos, modelos o RLS existentes. La futura ingesta real requiere decidir clasificación, proveedor y permisos con el usuario; no se autoriza por la existencia de este documento.

## QA de este lote

```bash
npm run test:asistente
npm run typecheck
npm run build
```

53 pruebas del módulo aprobadas (47 anteriores + 6 nuevas de corpus/recuperación); typecheck del conjunto disponible y lint focalizado sin errores. El entorno dispone del módulo, no del clon completo: repetir build y pruebas completas en el clon local. Las pruebas no realizan llamadas a Gemini, no certifican defensa contra prompt injection del modelo y no consumen tokens. No se requieren variables de entorno nuevas.
