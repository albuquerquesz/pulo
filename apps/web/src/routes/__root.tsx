import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { AppProvider, Carregando, useApp } from '@/features/app';
import { AvisoNaTela } from '@/features/app/AvisoNaTela';
import { RegistrarPwa } from '@/features/pwa/RegistrarPwa';
import { autenticacaoDoApp } from '@/features/sessao/auth';
import { TemaProvider } from '@/theme';

import estilos from '../styles.css?url';

type ComFilhos = { children: ReactNode };

// Um cliente de login por execução do app.
const autenticacao = autenticacaoDoApp();

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#8FE05A' },
      { name: 'apple-mobile-web-app-title', content: 'Pulo' },
      { title: 'Pulo' },
      { name: 'description', content: 'Hábitos e foco sem culpa, com um sapo que cresce junto com você.' },
    ],
    links: [
      { rel: 'stylesheet', href: estilos },
      { rel: 'icon', type: 'image/png', href: '/favicon.png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }),
  shellComponent: Documento,
  component: Raiz,
});

function Documento({ children }: ComFilhos) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Raiz() {
  return (
    <AppProvider autenticacao={autenticacao}>
      <TemaDoUsuario>
        <Conteudo />
      </TemaDoUsuario>
      <RegistrarPwa />
    </AppProvider>
  );
}

function TemaDoUsuario({ children }: ComFilhos) {
  const { user } = useApp();
  return (
    <TemaProvider tema={user?.theme ?? 'sistema'} reduzirMovimento={user?.reduceMotion ?? false}>
      {children}
    </TemaProvider>
  );
}

function Conteudo() {
  const { carregando, aviso, esconderAviso } = useApp();
  // Até a abertura responder, não há tela para mostrar.
  if (carregando) return <Carregando />;

  return (
    <>
      <Outlet />
      {aviso ? <AvisoNaTela aviso={aviso} onEsconder={esconderAviso} /> : null}
    </>
  );
}
