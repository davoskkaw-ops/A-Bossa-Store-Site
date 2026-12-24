'use client';

// Falha ao carregar Masculino: aviso em texto, com nova tentativa. Não mostra detalhe técnico ao cliente.
import { CatalogoErro } from '@/components/store/CatalogoErro';

export default function MasculinoErro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CatalogoErro titulo="Masculino" tentarDeNovo={reset} />;
}
