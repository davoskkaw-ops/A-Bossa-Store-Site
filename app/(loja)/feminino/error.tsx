'use client';

// Falha ao carregar Feminino: aviso em texto, com nova tentativa. Não mostra detalhe técnico ao cliente.
import { CatalogoErro } from '@/components/store/CatalogoErro';

export default function FemininoErro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CatalogoErro titulo="Feminino" tentarDeNovo={reset} />;
}
