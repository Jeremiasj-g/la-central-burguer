'use client';

import { adminSidebarActionClass, adminSidebarIconClass } from './admin-sidebar.styles';

import { Download, CheckCircle2 } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

interface AdminPwaState {
  installed: boolean;
  installing: boolean;
  install: () => Promise<void>;
}

const AdminPwaContext = createContext<AdminPwaState | null>(null);

function isStandalone() {
  const iosNavigator = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || iosNavigator.standalone === true;
}

export function AdminPwaProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);

  // Este provider vive en /admin/layout, también durante el login.
  // Evita perder beforeinstallprompt cuando el usuario pasa del login al panel.
  useEffect(() => {
    setInstalled(isStandalone());

    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    }

    function onInstalled() {
      setInstalled(true);
      setInstallPrompt(null);
      toast.success('La Central Admin quedó instalada.');
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    // Scope propio: el service worker Push de Delivery usa /delivery/.
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin/' })
        .catch(() => {
          // La web sigue operativa; el navegador puede ofrecer instalación manual.
        });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (installed || installing) return;

    if (installPrompt) {
      setInstalling(true);
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        setInstallPrompt(null);
        if (choice.outcome === 'accepted') {
          // appinstalled confirmará la instalación; no anticipar éxito.
          toast.info('Terminá de instalar La Central Admin desde el navegador.');
        }
      } catch {
        toast.info('Abrí el menú del navegador y elegí «Instalar aplicación».');
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      toast.info('En Safari: tocá Compartir y elegí «Añadir a pantalla de inicio».');
    } else {
      toast.info('En el menú del navegador elegí «Instalar aplicación» o «Agregar a pantalla principal».');
    }
  }

  return (
    <AdminPwaContext.Provider value={{ installed, installing, install }}>
      {children}
    </AdminPwaContext.Provider>
  );
}

export function AdminInstallButton() {
  const pwa = useContext(AdminPwaContext);
  if (!pwa) return null;

  return (
    <button
      type="button"
      onClick={() => void pwa.install()}
      disabled={pwa.installed || pwa.installing}
      title={pwa.installed ? 'Panel instalado' : 'Instalar La Central Admin'}
      className={adminSidebarActionClass}
    >
      <span className={adminSidebarIconClass}>
        {pwa.installed ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Download size={16} strokeWidth={1.8}/>}
      </span>
      {pwa.installed ? 'Panel instalado' : pwa.installing ? 'Preparando instalación…' : 'Instalar panel'}
    </button>
  );
}
