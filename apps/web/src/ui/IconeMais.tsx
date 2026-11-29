/** O "+" desenhado, no lugar do caractere: mesmo peso e alinhamento em qualquer fonte. Tem o tamanho da letra em volta. */
export function IconeMais({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-[1em] shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
      <path d="M8 2.5v11M2.5 8h11" />
    </svg>
  );
}
