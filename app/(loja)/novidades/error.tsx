'use client';

// Falha ao carregar Novidades: aviso em texto, com nova tentativa. Não mostra detalhe técnico ao cliente.
import { CatalogoErro } from '@/components/store/CatalogoErro';

export default function NovidadesErro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <CatalogoErro titulo="Novidades" tentarDeNovo={reset} />;
}
