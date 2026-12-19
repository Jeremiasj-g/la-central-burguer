# Documentación funcional y técnica · La Central Burger

**Corte:** 19/12/2026, main 013e1c7. **Estado:** primera auditoría estática de servicios, tipos, navegación, documentación existente y migraciones seleccionadas. No certifica ejecución, despliegue ni cobertura total. Material interno, no autorizado para envío a modelos.

## Leer primero

- [Arquitectura](architecture/system.md)
- [Glosario y definiciones de negocio](business/glossary.md)
- [AGENTS.md](../AGENTS.md)

## Módulos

Cada ficha contiene alcance, historias de usuario retrospectivas, reglas, contratos funcionales, criterios de aceptación pendientes y fuentes de verdad. No reescribe los servicios existentes.

- [Catálogo y categorías](business/catalogo.md)
- [Ingredientes, recetas y costos](business/ingredientes-recetas.md)
- [Descuentos y campañas](business/promociones.md)
- [Pedidos y checkout](business/pedidos-checkout.md)
- [Venta mostrador y canales](business/ventas.md)
- [Cobros y saldos](business/cobros.md)
- [Delivery y reparto](business/delivery.md)
- [Clientes y cuentas](business/clientes.md)
- [Personal y pagos a empleados](business/personal.md)
- [Usuarios, roles y configuración](business/acceso-configuracion.md)
- [Dashboard, reportes y rentabilidad](business/reportes.md)

## Base de datos

- [Diccionario identidad](database/model/identidad.md)
- [Diccionario catalogo](database/model/catalogo.md)
- [Diccionario operacion](database/model/operacion.md)
- [Diccionario clientes](database/model/clientes.md)
- [Diccionario configuracion](database/model/configuracion.md)
- [Diccionario reparto](database/model/reparto.md)
- [Diccionario personal](database/model/personal.md)
- [Relaciones y seguridad](database/relationships.md)
- [RPC declaradas](database/rpc-catalog.md)

## Mantenimiento

Documentar cada cambio de comportamiento, contrato o datos junto a su implementación. Verificar contra servicio, schema, migración y pruebas; marcar implementado, planificado, no verificado o condicionado a un flag. No crear duplicados: los documentos previos de diseño y rollout permanecen como evidencia histórica; si existe contradicción, no utilizarlos como fuente vigente sin revisión. No guardar ejemplos de filas reales, secretos o información personal.

## Pendientes de ampliación

- Validar cada constraint SQL, política RLS, permiso y función contra migraciones y, si se autoriza, esquema DEV; completar contratos exhaustivos por operación con errores y pruebas.
- Completar funciones auxiliares, galería, autenticación de clientes y flujos específicos no inventariados individualmente. Actualizar por módulo, no asumir que el tipo central comprende todas las tablas.
- Ejecutar criterios de aceptación en entorno DEV. No se realizaron pruebas funcionales en esta auditoría exclusivamente documental.
- Preparación de corpus: las reglas reales requieren revisión de privacidad y autorización explícita; esta documentación no se indexa de forma automática ni permite acceso a datos actuales.

## Preparación para asistentes

- [Política de conocimiento](assistant/knowledge-policy.md)
- [Manifiesto denegado por defecto](assistant/knowledge-manifest.json)
- [Banco de evaluación](assistant/evaluation-cases.md)

## Contratos ampliados (segunda revisión)

- [Contrato de ventas de mostrador](contracts/counter-sales.md)
- [Contrato de composición de recetas](contracts/recipes.md)
- [Contrato de cobros y correcciones](contracts/payments.md)
- [Contratos de consulta y margen histórico](contracts/reporting.md)

Se inspeccionaron las funciones y validaciones citadas para cuatro dominios de mayor impacto. Continúa pendiente la matriz completa de restricciones/RLS y ejecución de pruebas por dominio. No se autoriza exportación de estos contratos al proveedor.

## Contratos del asistente en desarrollo

- [Respuestas estructuradas, fases 6.1–6.5](assistant-visualizations.md): transporte, modelos, gráficos, tablas, KPI y CSV de ensayo; uso interno, no autorizado para indexación o proveedor.
