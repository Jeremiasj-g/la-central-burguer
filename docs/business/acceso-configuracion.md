# Usuarios, roles y configuración

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/usuarios`, `/admin/configuracion`; autenticación administrativa, roles/permisos, parámetros del local y métodos de pago.

## Historias de usuario

- Como administrador quiero definir qué acceso tiene cada persona.
- Como administrador quiero modificar configuración sin alterar históricos.

## Reglas de negocio

- Modelo actual usa profiles(active, archived_at), roles y permisos con tablas de relación; no asumir profiles.role del documento antiguo.
- Usuarios se gestionan con RPC y Edge Functions; sesión y autorización en servidor/BD prevalecen sobre UI.
- Configuración de negocio incluye horarios por día, días cerrados, mantenimiento, métodos de pago, información comercial y parámetros de delivery.
- getBusinessConfig lee singleton id=1 y métodos ordenados; actualización centralizada y Realtime.
- Los valores de configuración actuales no son snapshots de ventas pasadas.
- El catálogo de permisos vigente debe consultarse mediante contexto de acceso; no inferir permisos de un nombre de rol.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Dashboard de acceso | sesión | AccessManagementDashboard |
| Gestionar usuario | AccessUserFormPayload, estado/archivo según operación | resultado de RPC/Edge Function o error |
| Gestionar rol | AccessRoleFormPayload | crear/editar/eliminar con RPC |
| Leer/actualizar configuración | BusinessConfig / Partial<BusinessConfig> | configuración actual; errores de Storage o base |

## Seguridad y límites

Privado: usuarios, permisos, claves, coordenadas, datos bancarios, contactos y auditoría. No exportar a proveedor. Revisar política concreta en migración antes de garantizar acceso.

## Criterios de aceptación (a ejecutar)

- [ ] Usuario inactivo no obtiene acceso administrativo.
- [ ] Ausencia de permiso no se resuelve ocultando sólo botón.
- [ ] Cambio de configuración no altera pedidos históricos.

## Fuentes de verdad

- [`src/features/access/services/access.service.ts`](../../src/features/access/services/access.service.ts)
- [`src/features/configuracion/services/configuracion.service.ts`](../../src/features/configuracion/services/configuracion.service.ts)
- [`src/shared/constants/routes.ts`](../../src/shared/constants/routes.ts)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.
