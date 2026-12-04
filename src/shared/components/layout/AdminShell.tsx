'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, X } from 'lucide-react';
import { AdminNotifications } from './AdminNotifications';
import { AdminMaintenanceControl } from './AdminMaintenanceControl';
import { AdminPushControls } from './AdminPushControls';
import { AdminInstallButton } from './AdminPwaProvider';
import { useEffect, useRef, useState } from 'react';
import { ADMIN_NAVIGATION } from '@/shared/constants/navigation';
import { ROUTES } from '@/shared/constants/routes';
import { cn } from '@/shared/utils/cn';
import { getAdminSession, logoutAdmin, type AdminSession } from '@/features/auth/services/auth.service';
import { BurgerLoader } from '@/shared/components/ui/BurgerLoader';
import { AdminUnsavedChangesProvider, useGuardedNavigation } from './AdminUnsavedChanges';
import { adminSidebarItemClass, adminSidebarActionClass, adminSidebarIconClass } from './admin-sidebar.styles';

// Evitamos rangos fijos: si se agrega un módulo, ninguno desaparece del menú.
const ADMIN_NAV_GROUPS = (['Resumen', 'Catálogo', 'Operación', 'Administración'] as const).map((label) => ({
  label,
  items: ADMIN_NAVIGATION.filter((item) => item.group === label),
}));

export function AdminShell({ children }: { children: React.ReactNode }) {
  return <AdminUnsavedChangesProvider><AdminShellContent>{children}</AdminShellContent></AdminUnsavedChangesProvider>;
}
function AdminShellContent({ children }: { children: React.ReactNode }) {
  const requestNavigation = useGuardedNavigation();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const panel = mobilePanelRef.current;
    if (!panel) return;
    const getFocusable = () => Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')).filter(element => element.getClientRects().length > 0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    getFocusable()[0]?.focus({ preventScroll: true });
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); setMobileOpen(false); }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      const first = items[0], last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !panel?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
    const desktop = window.matchMedia('(min-width: 1024px)');
    const handleResize = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener('change', handleResize);
    document.addEventListener('keydown', handleKey);
    return () => {
      desktop.removeEventListener('change', handleResize);
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      if (!desktop.matches) menuButtonRef.current?.focus({ preventScroll: true });
    };
  }, [mobileOpen]);
  const [checked, setChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [session, setSession] = useState<AdminSession | null>(null);

  useEffect(() => {
    let active = true;

    getAdminSession()
      .then((currentSession) => {
        if (!active) return;
        if (!currentSession) {
          router.replace(ROUTES.adminLogin);
          return;
        }
        setSession(currentSession);
        setChecked(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : 'No se pudo validar la sesión.');
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await logoutAdmin();
    router.replace(ROUTES.adminLogin);
  }

  if (authError) {
    return (
      <div className="grid min-h-screen place-items-center bg-central-carbon px-5 text-white">
        <div className="max-w-lg rounded-sm border border-red-400/30 bg-red-500/10 p-5 text-center text-sm text-red-100">
          {authError}
        </div>
      </div>
    );
  }

  if (!checked) {
    return (
      <div className="grid min-h-screen place-items-center bg-central-carbon">
        <BurgerLoader />
      </div>
    );
  }

  const displayName = session?.name?.trim() || session?.email?.split('@')[0] || 'Administrador';
  const displayEmail = session?.email || 'Sin email';
  const avatarInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'AD';

  const renderSidebar = (mobile = false) => (
    <aside className="flex h-full flex-col overflow-hidden bg-[#191b20] text-white">
      <div className="mx-3 border-b border-white/[.08] px-2 pb-4 pt-5">
        <div className="flex min-w-0 items-center gap-3 py-1.5">
          <div className="shrink-0">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/[.09] text-sm font-semibold text-white/90">
              {avatarInitials}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight text-white">{displayName}</p>
            <p className="mt-0.5 truncate text-[11px] text-white/60">{displayEmail}</p>
          </div>
          {mobile ? <button type="button" aria-label="Cerrar navegación" onClick={() => setMobileOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-white/70 transition-colors duration-200 motion-reduce:transition-none hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-central-orange"><X size={18}/></button> : null}
        </div>
      </div>

      <nav aria-label="Navegación administrativa" className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pt-4 pb-12">
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4 last:mb-0">
            <p className="mb-1.5 px-3 text-[11px] font-medium text-white/55">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(item.href + '/');

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={(event) => {
                      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      requestNavigation(() => { setMobileOpen(false); router.push(item.href); });
                    }}
                    className={cn(
                      adminSidebarItemClass,
                      active ? 'bg-white/[.08] text-white font-semibold' : 'text-white/70 hover:bg-white/[.05] hover:text-white',
                    )}
                  >
                    {active ? <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-central-orange"/> : null}
                    <span className={cn(adminSidebarIconClass, active ? 'text-central-orange' : 'text-white/65')}>
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.development ? (
                      <span className="shrink-0 text-[10px] font-medium text-amber-300/90" title="Módulo en desarrollo">Dev</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative z-10 shrink-0 bg-[#191b20] px-3 py-3">
        {/* The scroll edge fades into the fixed actions without blocking navigation. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-10 h-10 bg-gradient-to-t from-[#191b20] via-[#191b20]/65 to-transparent backdrop-blur-[6px] [mask-image:linear-gradient(to_top,black_0%,transparent_100%)]" />
        <AdminInstallButton />
        <AdminPushControls />
        <button
          type="button"
          onClick={() => requestNavigation(() => { void handleLogout(); })}
          className={adminSidebarActionClass}
        >
          <span className={adminSidebarIconClass}><LogOut size={17} strokeWidth={1.75} /></span>
          Cerrar sesión
        </button>
      </div>
    </aside>
  );

  return (
    <div className="admin-scope min-h-screen bg-[#f5f5f5] text-central-carbon">
      <div className="fixed inset-y-0 left-0 z-40 hidden w-[250px] lg:block">{renderSidebar()}</div>

      {typeof document !== 'undefined' && createPortal(
        <div data-state={mobileOpen ? 'open' : 'closed'} aria-hidden={!mobileOpen} inert={!mobileOpen}
          className="lcb-side-drawer-overlay lg:hidden"
          style={{position:'fixed',inset:0,zIndex:70,overflow:'hidden',pointerEvents:mobileOpen?'auto':'none',visibility:mobileOpen?'visible':'hidden',transition:mobileOpen?'visibility 0s':'visibility 0s linear 200ms'}}>
          <button type="button" aria-label="Cerrar menú" tabIndex={-1} onClick={() => setMobileOpen(false)}
            style={{position:'absolute',inset:0,width:'100%',height:'100%',zIndex:0,padding:0,border:0,backgroundColor:mobileOpen?'rgba(0,0,0,.65)':'transparent',backdropFilter:mobileOpen?'blur(6px)':'none',transition:'background-color 200ms ease-out'}} />
          <div ref={mobilePanelRef} role="dialog" aria-modal={mobileOpen} aria-label="Menú de administración"
            className="lcb-side-drawer-panel"
            style={{position:'absolute',top:0,bottom:0,left:0,width:'264px',maxWidth:'85vw',height:'100%',zIndex:1,background:'#191b20',borderRadius:0,fontFamily:'var(--lcb-admin-font-family)',transform:mobileOpen?'translateX(0)':'translateX(-100%)',transition:mobileOpen?'transform 200ms cubic-bezier(.2,.7,.2,1)':'transform 200ms cubic-bezier(.4,0,.8,.3)'}}>
            {renderSidebar(true)}
          </div>
        </div>,
        document.body,
      )}

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-neutral-200/55 bg-[#f5f5f5]/65 px-4 backdrop-blur-[10px] sm:h-[76px] sm:px-6">
          <button ref={menuButtonRef} type="button" aria-expanded={mobileOpen} className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-neutral-200/80 bg-white/45 text-neutral-700 transition-[background-color,border-color] duration-200 hover:border-central-orange/30 hover:bg-white/70 lg:hidden" onClick={() => setMobileOpen((value) => !value)} aria-label={mobileOpen?'Cerrar navegación':'Abrir navegación'}>
            {mobileOpen ? <X /> : <Menu />}
          </button>
          <div className="ml-auto flex items-center gap-3">
            <AdminNotifications />
            <AdminMaintenanceControl />
            <Link href={ROUTES.home} onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              requestNavigation(() => router.push(ROUTES.home));
            }} className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-[11px] bg-central-orange/10 px-4 py-2 text-[12px] font-semibold text-central-ember transition-[background-color,color,transform] duration-200 hover:bg-central-orange hover:text-white active:scale-[.98]">Ver sitio</Link>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
