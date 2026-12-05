import { BOTAO_PEQUENO } from '../perfil/estilos';
import { Linha, Linhas } from '../perfil/Linha';
import { Secao } from '../perfil/Secao';
import { useInstalacao, type Instalacao } from './instalar';

/** A seção "Aplicativo" do Perfil. Só aparece quando há o que oferecer (instalar com um toque, ou o passo a passo do iPhone). */
export function InstalarApp() {
  return <InstalarAppDaTela instalacao={useInstalacao()} />;
}

/** A parte visual, separada para os testes passarem o estado direto. */
export function InstalarAppDaTela({ instalacao }: { instalacao: Instalacao }) {
  const { estado, instalar } = instalacao;
  if (estado === 'instalado' || estado === 'indisponivel') return null;

  return (
    <Secao titulo="Aplicativo">
      <Linhas>
        {estado === 'pode_instalar' ? (
          <Linha titulo="Instalar o Pulo" detalhe="abre da tela inicial, sem a barra do navegador">
            <button type="button" onClick={() => void instalar()} aria-label="Instalar o Pulo" className={BOTAO_PEQUENO}>
              Instalar
            </button>
          </Linha>
        ) : (
          <Linha titulo="Instalar o Pulo" detalhe="no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início">
            <span className="font-extrabold text-muted">No iPhone</span>
          </Linha>
        )}
      </Linhas>
    </Secao>
  );
}
