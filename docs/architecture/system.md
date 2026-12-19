# Arquitectura de La Central Burger

Clasificación interna. Corte estático main 013e1c7, 19/12/2026. No se verificó despliegue.

- Next.js App Router y React, TypeScript, Tailwind CSS; npm como gestor. Supabase/PostgreSQL, Auth, Storage, Realtime. Recharts para visualizaciones, skeletons durante carga. Versiones exactas: [package.json](../../package.json) y [lockfile](../../package-lock.json).
- Separación por feature: páginas/componentes → hooks → servicios y utilidades → Supabase o Route Handlers. Los componentes no son frontera de autorización. Route Handlers validan entradas y orquestan operaciones externas; RPC y RLS aplican la seguridad en BD. No se agrega una arquitectura paralela tipo Server Actions de RestoDev.
- Sitio público: inicio, menú, cuenta, checkout y confirmación. Administración: dashboard, catálogo, pedidos, mostrador, reparto, personal, acceso, clientes, reportes, configuración. El panel de reparto está marcado desarrollo en navegación.
- Datos reales: PostgreSQL; borradores navegador según [política de persistencia](../PERSISTENCE_POLICY.md). Los cálculos históricos se basan en snapshots. No confundir configuración vigente con históricos ni controles de UI con autorización.
- Fuente de navegación: [routes.ts](../../src/shared/constants/routes.ts), [navigation.ts](../../src/shared/constants/navigation.ts). Guía de ingeniería [AGENTS.md](../../AGENTS.md).

## Límite de confianza

Código y migraciones del commit de referencia documentan el contrato previsto. Un tipo no confirma un constraint, un servicio no confirma un despliegue, y un documento previo no sustituye evidencia. En caso de contradicción, revisar implementación y pruebas y registrar la resolución. No se extraen credenciales, PII, datos de negocio ni configuración real.
