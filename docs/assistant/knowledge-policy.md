# Política del corpus de conocimiento

Estado: preparación documental, no integración real. El [manifiesto](knowledge-manifest.json) es inventario de fuentes internas y **no habilita ingestión**. Ningún documento incluido está aprobado para proveedor externo. Por defecto se deniega el envío. El modo gratuito utiliza exclusivamente escenarios ficticios.

## Separación de usos

- Documentación de ingeniería (AGENTS, arquitectura y contratos): destinada a mantenimiento y agentes de desarrollo autorizados, no al asistente comercial.
- Documentación funcional interna: reglas, definiciones y flujos verificados contra código. Antes de utilizarla en RAG, revisión del propietario, clasificación por fragmento, eliminación de información restringida y autorización del proveedor/entorno.
- Datos comerciales, PII, credenciales, auditoría, salarios, geolocalización, costos y movimientos: no importar al corpus. Consultas futuras mediante herramientas autorizadas, con mínimos datos y permisos de sesión.
- Corpus sintético: ejemplos inventados para desarrollar sin costos adicionales de API, explícitamente etiquetados y sin copiar datos ni reglas comerciales privadas. El corpus de prueba se versiona por separado en la rama del asistente; sus fragmentos ficticios no autorizan la incorporación de documentación interna.

## Proceso para incorporar contenido (pendiente de aprobación)

1. Identificar fuentes versionadas, verificar contra código y migraciones, confirmar alcance y permiso.
2. Preparar fragmentos autónomos por regla o pregunta, con id estable, versión, módulo, fuente, clasificación, estado, fecha y SHA; no concatenar documentos completos al prompt. Mantener estados planificado/implementado separados.
3. Revisión humana de cada fragmento; default deny, no autorizar por extensión, ruta o similitud. Las reglas de acceso se ejecutan antes de recuperar, no mediante instrucciones al modelo.
4. Índice FTS/lexical/vector únicamente para fragmentos aprobados del entorno; eliminar versiones obsoletas de resultados manteniendo referencias históricas. No regenerar embeddings sin autorización y presupuesto.
5. Evaluar preguntas positivas, ambiguas, fuera de alcance, conflictos entre versiones, inyección de instrucciones y fuga de información. Medir precisión, recall, abstención y fidelidad de respuestas; mantener un conjunto de prueba independiente.
6. Antes de activar: verificar permisos, auditoría, aislamiento, fallos y cuota; aprobar explicitamente el cambio de configuración.

La publicación de documentación en Git no concede acceso runtime a esos archivos ni autoriza su uso por Gemini. No cargar documentos completos al modelo ni cambiar el corpus sin revisión.

