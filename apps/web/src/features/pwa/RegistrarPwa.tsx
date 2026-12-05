import { useEffect } from 'react';

import { ambienteAtual, registrarServiceWorker } from './registrar';

/** Registra o service worker uma vez, depois que a tela abriu. Não desenha nada. */
export function RegistrarPwa() {
  useEffect(() => {
    void registrarServiceWorker(ambienteAtual());
  }, []);
  return null;
}
