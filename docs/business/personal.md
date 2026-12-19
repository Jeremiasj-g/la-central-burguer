# Personal y pagos a empleados

**Clasificación:** interna; no autorizada para proveedores de IA. **Estado:** inventario verificado estáticamente contra `main` al 19/12/2026 (`013e1c7`); no acredita despliegue ni ejecución. 

## Alcance y recorrido

`/admin/personal`. Registro interno de asistencias, tarifas, liquidaciones, anticipos y pagos. Código permite los dos entornos configurados, no prueba migraciones activas.

## Historias de usuario

- Como administrador quiero registrar y aprobar jornadas antes de liquidarlas.
- Como administrador quiero documentar anticipos y pagos sin doble contabilización.

## Reglas de negocio

- Perfil con rol staff identifica empleado; legajo preserva relaciones.
- Asistencia presente/ausente y aprobación pendiente/aprobado son dimensiones separadas. Sin registrar no equivale a ausencia.
- Tarifas versionadas; aprobación conserva importe snapshot. El servicio contempla tarifas diarias y especiales.
- Lote semanal y aprobación son RPC distintas; selección en UI no equivale a guardar.
- Liquidar por período a partir de jornadas aprobadas; período solapado y jornadas pendientes necesitan revisión.
- Anticipo aplicado reduce saldo de liquidación, no representa nuevo egreso; reversiones con motivo.
- Reporte/comprobante es registro interno, no recibo legal ni acreditación bancaria.

## Contratos funcionales

| Operación | Entrada / condición | Resultado / error |
| --- | --- | --- |
| Guardar semana | changes | admin_staff_save_week; lote atómico según documento V2 |
| Aprobar | ids | admin_staff_approve_week; snapshot de jornadas |
| Liquidar lote | ids, fromDay/toDay | admin_staff_create_payroll_batch |
| Registrar/aplicar pago | importe, tipo, referencias, clave | movimiento y aplicación explícita |
| Leer dashboard | fromDay/toDay | StaffDashboard |

## Seguridad y límites

Altamente restringido. No enviar nombres, jornales, remuneraciones, comprobantes ni asistencias a proveedor. Documento V2 describe un estado anterior; habilitación en producción no verificada. No es una nómina laboral formal.

## Criterios de aceptación (a ejecutar)

- [ ] Día sin registrar no genera ausencia automática.
- [ ] Cambiar tarifa no altera snapshot aprobado.
- [ ] Aplicar anticipo no duplica egreso.
- [ ] Períodos solapados se rechazan.

## Fuentes de verdad

- [`src/features/personal/services/staff-payroll.service.ts`](../../src/features/personal/services/staff-payroll.service.ts)
- [`src/features/personal/pages/PersonalAdminPage.tsx`](../../src/features/personal/pages/PersonalAdminPage.tsx)
- [`docs/STAFF_PAYROLL_V2.md`](../../docs/STAFF_PAYROLL_V2.md)
- [`src/lib/supabase/database.types.ts`](../../src/lib/supabase/database.types.ts)

No interpretar los criterios pendientes como pruebas realizadas. Las restricciones de BD y permisos se determinan en las migraciones, no por este documento.
