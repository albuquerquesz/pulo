import { fireEvent, render, screen } from '@testing-library/react';

import { DEFAULT_GUIA } from '@pulo/core/domain/user-metadata';

import { CartaoDoGuia } from './CartaoDoGuia';
import { progressoDoGuia } from './logic';

vi.mock('@tanstack/react-router', () => ({ Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a> }));

describe('CartaoDoGuia', () => {
  test('aberto mostra os passos e o progresso; o X recolhe', () => {
    const mudar = vi.fn();
    render(<CartaoDoGuia dados={{ guia: DEFAULT_GUIA, progresso: progressoDoGuia({ habito: true, foco: false, loja: false }) }} mudar={mudar} />);
    expect(screen.getByText('Marque um hábito')).toBeTruthy();
    expect(screen.getByText(', feito')).toBeTruthy();
    expect(screen.getAllByText('Ir ›')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Esconder os primeiros pulos' }));
    expect(mudar).toHaveBeenCalledWith({ estado: 'recolhido' });
  });

  test('recolhido vira um botão com o progresso, que reabre ou dispensa de vez', () => {
    const mudar = vi.fn();
    render(<CartaoDoGuia dados={{ guia: { ...DEFAULT_GUIA, estado: 'recolhido' }, progresso: progressoDoGuia({ habito: true, foco: true, loja: false }) }} mudar={mudar} />);
    fireEvent.click(screen.getByRole('button', { name: /Primeiros pulos · 2\/3/ }));
    expect(mudar).toHaveBeenCalledWith({ estado: 'aberto' });
    fireEvent.click(screen.getByRole('button', { name: 'Não mostrar mais os primeiros pulos' }));
    expect(mudar).toHaveBeenCalledWith({ estado: 'dispensado' });
  });

  test('com tudo feito comemora e Fechar dispensa', () => {
    const mudar = vi.fn();
    render(<CartaoDoGuia dados={{ guia: DEFAULT_GUIA, progresso: progressoDoGuia({ habito: true, foco: true, loja: true }) }} mudar={mudar} />);
    expect(screen.getByText('Você pegou o jeito!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(mudar).toHaveBeenCalledWith({ estado: 'dispensado' });
  });
});
