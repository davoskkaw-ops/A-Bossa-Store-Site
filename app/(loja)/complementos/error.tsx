'use client';

// Falha ao carregar Complementos: aviso em texto, com nova tentativa. Não mostra detalhe técnico ao cliente.
import { CatalogoErro } from '@/components/store/CatalogoErro';

export default function ComplementosErro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CatalogoErro titulo="Complementos" tentarDeNovo={reset} />;
}
