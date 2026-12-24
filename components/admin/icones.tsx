// Ícones do painel no mesmo traço da loja: 1,4 px, pontas arredondadas, grade de 24. Tamanho e cor vêm do CSS.
import type { ReactNode } from 'react';

const DESENHO = {
  casa: <path d="M4 11.2 12 4l8 7.2V20h-5.4v-5.4H9.4V20H4z" />,
  sacola: <path d="M5 8h14l-.9 12.5H5.9zM9 10.4V6.6a3 3 0 0 1 6 0v3.8" />,
  caixa: <path d="M4 8.2 12 4l8 4.2v8L12 20.5l-8-4.3zM4 8.2l8 4.2 8-4.2M12 12.4v8.1M8 6.1l8 4.2" />,
  etiqueta: (
    <>
      <path d="M12.6 4H20v7.4l-8.7 8.7-7.4-7.4z" />
      <circle cx="16.4" cy="7.6" r="1.1" />
    </>
  ),
  estoque: <path d="M8 4h8v7.6H8zM3.4 11.6H12V20H3.4zM12 11.6h8.6V20H12zM10.8 4v2.8h2.4V4M6.5 11.6v2.8h2.4v-2.8M15.1 11.6v2.8h2.4v-2.8" />,
  pessoas: (
    <>
      <circle cx="12" cy="9" r="3.2" />
      <path d="M6 19.6c.5-3.7 2.8-5.6 6-5.6s5.5 1.9 6 5.6M7.2 5.2a2.7 2.7 0 0 0-.7 5.2M4.6 13.3c-1.5.8-2.3 2.2-2.5 4.2M16.8 5.2a2.7 2.7 0 0 1 .7 5.2M19.4 13.3c1.5.8 2.3 2.2 2.5 4.2" />
    </>
  ),
  barras: <path d="M3.6 15.4h2.8V20H3.6zM8.5 12h2.8v8H8.5zM13.3 8.5h2.8V20h-2.8zM18.2 4.5H21V20h-2.8z" />,
  desconto: (
    <>
      <path d="M14.8 4.2A3.3 3.3 0 0 1 19.2 7.8A3.3 3.3 0 0 1 20.2 13.4A3.3 3.3 0 0 1 17.3 18.4A3.3 3.3 0 0 1 12.0 20.3A3.3 3.3 0 0 1 6.7 18.4A3.3 3.3 0 0 1 3.8 13.4A3.3 3.3 0 0 1 4.8 7.9A3.3 3.3 0 0 1 9.2 4.2A3.3 3.3 0 0 1 14.8 4.2z" />
      <path d="m9 15 6-6" />
      <circle cx="9.5" cy="9.6" r=".9" />
      <circle cx="14.5" cy="14.4" r=".9" />
    </>
  ),
  conversa: <path d="M12 4.2c4.9 0 8.7 3.3 8.7 7.5S16.9 19.2 12 19.2c-1.2 0-2.4-.2-3.4-.6L4 20.2l1.3-3.7a6.9 6.9 0 0 1-2-4.8c0-4.2 3.8-7.5 8.7-7.5z" />,
  loja: <path d="M5 4.5h14l2 4.7a2.5 2.5 0 0 1-4.5 1.3 2.7 2.7 0 0 1-4.5 0 2.7 2.7 0 0 1-4.5 0A2.5 2.5 0 0 1 3 9.2zM4.6 11.5V20h14.8v-8.5" />,
  folha: <path d="M5 3.5h9.5L19 8v12.5H5zM14.5 3.5V8H19M8.5 12.5h7M8.5 16h7" />,
  selo: <path d="M5 4h14v16H5zM8.5 12.2l2.4 2.4 4.7-5" />,
  engrenagem: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m10.3 3-.5 2.5-1.9 1.1-2.4-.8-1.7 3 1.9 1.7v2.2l-1.9 1.7 1.7 3 2.4-.8 1.9 1.1.5 2.5h3.4l.5-2.5 1.9-1.1 2.4.8 1.7-3-1.9-1.7v-2.2l1.9-1.7-1.7-3-2.4.8-1.9-1.1-.5-2.5z" />
    </>
  ),
  carrinho: (
    <>
      <path d="M2.5 4.5h2.8l2.6 11h10.6l2-8H6" />
      <circle cx="9.2" cy="19" r="1.3" />
      <circle cx="17" cy="19" r="1.3" />
    </>
  ),
  moedas: (
    <>
      <ellipse cx="14.5" cy="6.5" rx="6" ry="2.6" />
      <path d="M8.5 6.5v3.3M20.5 6.5v9.2c0 1.2-1.9 2.2-4.5 2.5M20.5 11.1c0 1.1-1.7 2-4 2.4" />
      <ellipse cx="9" cy="12.6" rx="6" ry="2.6" />
      <path d="M3 12.6v5c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-5M3 15.1c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6" />
    </>
  ),
  sino: <path d="M12 3.2c-3.5 0-5.7 2.6-5.7 6v4.1L4.2 17h15.6l-2.1-3.7V9.2c0-3.4-2.2-6-5.7-6zM9.7 19.2a2.4 2.4 0 0 0 4.6 0" />,
  direita: <path d="m9 5 7 7-7 7" />,
  esquerda: <path d="m15 5-7 7 7 7" />,
  baixo: <path d="m5 9 7 7 7-7" />,
  mais: <path d="M12 4v16M4 12h16" />,
  camera: (
    <>
      <path d="M3.5 7.5h4L9 5h6l1.5 2.5h4V19h-17z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type NomeIcone = keyof typeof DESENHO;

export function Icone({ nome, className }: { nome: NomeIcone; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {DESENHO[nome]}
    </svg>
  );
}
