// Ícones do estúdio: traço de 1,4 px, pontas arredondadas, grade de 24 px, cor herdada.
// As marcas dos canais seguem as cores de cada um: Google nas quatro cores, Meta em azul, Instagram e TikTok em traço escuro.
import type { ReactNode } from 'react';

function Traco({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export type NomeIcone =
  | 'casa'
  | 'criar'
  | 'campanha'
  | 'biblioteca'
  | 'calendario'
  | 'aprovar'
  | 'relatorio'
  | 'modelos'
  | 'ajustes'
  | 'refazer'
  | 'publico'
  | 'moedas'
  | 'seta'
  | 'baixo'
  | 'sino'
  | 'mais'
  | 'editar'
  | 'enviar'
  | 'confere'
  | 'tela'
  | 'menu'
  | 'fechar'
  | 'pessoa';

const DESENHO: Record<NomeIcone, ReactNode> = {
  casa: <path d="M4 10.5 12 3.5l8 7V20a.8.8 0 0 1-.8.8h-4.7v-6.3h-5v6.3H4.8A.8.8 0 0 1 4 20z" />,
  criar: <path d="M12 3c.7 5.6 3.4 8.3 9 9-5.6.7-8.3 3.4-9 9-.7-5.6-3.4-8.3-9-9 5.6-.7 8.3-3.4 9-9z" />,
  campanha: (
    <>
      <path d="M4 9.5h4l10-4.8v14.6L8 14.5H4z" />
      <path d="M7 14.5 8.3 20h3l-1.2-4.6M20.5 10v4" />
    </>
  ),
  biblioteca: (
    <>
      <path d="M3.5 4.5h17v15h-17z" />
      <circle cx="9" cy="9.5" r="1.6" />
      <path d="m4 17.5 5-4.5 3.5 3 3.5-3.5 4 4" />
    </>
  ),
  calendario: <path d="M3.5 5.5h17v15h-17zM3.5 10h17M8 3v4.5M16 3v4.5" />,
  aprovar: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.3 2.8 2.7L16 9.5" />
    </>
  ),
  relatorio: <path d="M4 13h3.6v7.5H4zM10.2 8.500h3.600v12h-3.600zM16.400 3.500H20v17h-3.600z" />,
  modelos: <path d="m12 3.500 9 4.700-9 4.700-9-4.700zM3 12.200l9 4.700 9-4.700M3 16l9 4.700L21 16" />,
  ajustes: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M10.300 3h3.400l.5 2.500 1.700 1 2.400-.9 1.700 3-1.900 1.600v2l1.900 1.600-1.700 3-2.400-.9-1.700 1-.5 2.600h-3.400l-.5-2.600-1.700-1-2.400.9-1.700-3 1.900-1.600v-2L4 8.600l1.700-3 2.400.9 1.700-1z" />
    </>
  ),
  refazer: <path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400L20 9.300M20 4.500v4.800h-4.800" />,
  publico: (
    <>
      <circle cx="9" cy="8.500" r="3.500" />
      <path d="M2.500 19.500c.6-3.500 3-5.500 6.500-5.500s5.900 2 6.500 5.500zM15.500 5.300a3.300 3.300 0 0 1 0 6.400M17.500 14.300c2.300.6 3.700 2.400 4 5.200" />
    </>
  ),
  moedas: (
    <>
      <ellipse cx="14.500" cy="6" rx="6" ry="2.500" />
      <path d="M8.500 6v3.500c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500V6M20.500 9.500V13c0 1.200-1.900 2.200-4.500 2.400" />
      <ellipse cx="9.500" cy="14" rx="6" ry="2.500" />
      <path d="M3.500 14v4c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500v-4" />
    </>
  ),
  seta: <path d="M4 12h16M14.500 6.500 20 12l-5.500 5.500" />,
  baixo: <path d="m6 9.500 6 6 6-6" />,
  sino: <path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4M12 3v2" />,
  mais: <path d="M12 4.500v15M4.500 12h15" />,
  editar: <path d="M19.500 12.500v7h-15v-15h8M9 15l.8-3.500L18.300 3l2.700 2.700-8.500 8.500z" />,
  enviar: <path d="M21 3 3 10.500l6.500 3.500L13 21zM9.500 14 21 3" />,
  confere: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  tela: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  menu: <path d="M3 7h18M3 12h18M3 17h18" />,
  fechar: <path d="M6 6l12 12M18 6 6 18" />,
  pessoa: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="9.500" r="3.200" />
      <path d="M6 18.500c.9-2.800 3-4.200 6-4.200s5.100 1.400 6 4.200" />
    </>
  ),
};

export function Icone({ nome }: { nome: NomeIcone }) {
  return <Traco>{DESENHO[nome]}</Traco>;
}

export function MarcaCanal({ canal }: { canal: string }) {
  if (canal === 'instagram') {
    return (
      <Traco>
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4.200" />
        <path d="M17 6.900v.1" strokeWidth="2" />
      </Traco>
    );
  }
  if (canal === 'meta_ads') {
    return (
      <Traco>
        <path
          stroke="#0866ff"
          strokeWidth="2.300"
          d="M12 9.800C10.600 7.500 9 6 7.200 6 4.400 6 2.500 9.700 2.500 13.500c0 2.800 1.100 4.500 3 4.500 2.300 0 4-3.200 6.500-8.200C13.400 7.500 15 6 16.800 6c2.800 0 4.700 3.700 4.700 7.500 0 2.800-1.100 4.500-3 4.500-2.300 0-4-3.200-6.500-8.200z"
        />
      </Traco>
    );
  }
  if (canal === 'google_ads') {
    return (
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
        <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#fbbc05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
    );
  }
  return (
    <svg viewBox="-1 -1 26 26" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12.525.02c1.310-.02 2.610-.01 3.910-.02.08 1.530.63 3.090 1.750 4.170 1.120 1.110 2.700 1.620 4.240 1.790v4.030c-1.440-.05-2.890-.35-4.200-.97-.57-.26-1.100-.59-1.620-.93-.01 2.920.01 5.840-.02 8.750-.08 1.400-.54 2.790-1.350 3.940-1.310 1.920-3.580 3.170-5.910 3.210-1.430.08-2.860-.31-4.080-1.030-2.020-1.190-3.440-3.370-3.650-5.710-.02-.5-.03-1-.01-1.490.18-1.900 1.120-3.720 2.580-4.960 1.660-1.440 3.980-2.130 6.150-1.720.02 1.480-.04 2.960-.04 4.440-.99-.32-2.150-.23-3.020.37-.63.41-1.110 1.040-1.360 1.750-.21.51-.15 1.070-.14 1.610.24 1.640 1.820 3.020 3.500 2.870 1.120-.01 2.190-.66 2.770-1.610.19-.33.4-.67.41-1.060.1-1.790.06-3.570.07-5.360.01-4.030-.01-8.050.02-12.070z" />
    </svg>
  );
}
