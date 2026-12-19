# Relaciones funcionales y seguridad

Corte main 013e1c7. Diagrama conceptual, no inventario de constraints SQL; verificar migraciones antes de modificar esquema.

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : clasifica
  PRODUCTS ||--o{ PRODUCT_INGREDIENTS : compone
  INGREDIENTS ||--o{ PRODUCT_INGREDIENTS : integra
  PRODUCTS ||--o{ PRODUCT_RECIPE_COMPONENTS : receta
  PRODUCTS ||--o{ PRODUCT_RECIPE_COMPONENTS : componente
  CUSTOMERS o|--o{ ORDERS : cliente_comercial
  ORDERS ||--o{ ORDER_ITEMS : lineas
  ORDERS ||--o{ ORDER_STATUS_HISTORY : estados
  CUSTOMER_ACCOUNTS ||--o{ CUSTOMER_ORDER_LINKS : cuenta
  ORDERS ||--o{ CUSTOMER_ORDER_LINKS : vinculo
  ORDERS ||--o| ORDER_PAYMENT_PLANS : plan
  ORDERS ||--o{ ORDER_PAYMENT_MOVEMENTS : cobros
  PROFILES ||--o{ USER_ROLES : asignaciones
  ROLES ||--o{ USER_ROLES : rol
  ROLES ||--o{ ROLE_PERMISSIONS : permisos
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : permiso
  DELIVERY_DRIVERS ||--o{ DELIVERY_ASSIGNMENTS : asignaciones
  ORDERS ||--o{ DELIVERY_ASSIGNMENTS : reparto
  DELIVERY_SETTLEMENTS ||--o{ DELIVERY_SETTLEMENT_ITEMS : rendicion
```

- Relaciones de cliente comercial y registrado son distintas y pueden solaparse.
- Snapshots de order_items conservan datos históricos incluso cuando referencia de producto/categoría falta. No recalcular el pasado con catálogo actual.
- RLS y RPC deben comprobar autorización sobre el usuario de sesión. La interfaz no autoriza. No utilizar credenciales de servicio en navegador ni permitir SQL arbitrario generado por IA.
- Auditoría, configuración, pagos, datos de personal, PII y rutas son restringidos. Nunca indexar datos de filas automáticamente.
- [Diccionarios por dominio](../KNOWLEDGE_INDEX.md#base-de-datos) y [catálogo RPC](rpc-catalog.md). La verificación detallada de FK/índices/políticas en cada migración queda pendiente en el inventario inicial; no se afirma un estado de producción.
