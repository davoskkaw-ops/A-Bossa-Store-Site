// Dados de demonstração. Produtos, preços e clientes são FICTÍCIOS e servem para revisar a prévia.
// Os preços dos exemplos do guia (camisa R$ 189, bolsa R$ 249, calça R$ 229, vestido R$ 259) foram
// mantidos para conferência com as telas de referência.
import { hashPassword } from '@/lib/auth/password';
import { COMMERCIAL_DEFAULTS } from '@/lib/config/brand';
import { pngForArt } from '@/lib/config/media';
import type {
  ArtKind,
  AuditEntry,
  Campaign,
  ContentJob,
  Look,
  Order,
  Product,
  Role,
  StoreState,
  UserAccount,
  Variant,
} from './types';

const NOW = '2026-12-23T09:00:00.000Z';

function img(id: string, art: ArtKind, alt: string, kind: 'frente' | 'corpo' = 'frente', color?: string) {
  return { id, kind, alt, art, placeholder: true, src: pngForArt(art, color), color, autorizada: false };
}

function v(sku: string, stock: number, opts: { color?: string; size?: string; volume?: string }): Variant {
  return { sku, stock, reserved: 0, ...opts };
}

function product(
  p: Omit<Product, 'createdAt' | 'updatedAt' | 'status' | 'variants'> & { variants: Variant[] },
): Product {
  return { status: 'publicado', createdAt: NOW, updatedAt: NOW, ...p };
}

export const SEED_PRODUCTS: Product[] = [
  product({
    id: 'p-camisa-linho',
    slug: 'camisa-de-linho',
    name: 'Camisa de linho',
    brand: 'Bossa',
    description: 'Camisa de linho com caimento solto, punhos dobráveis e fechamento em botões de madrepérola.',
    details: ['Linho 100%', 'Modelagem reta', 'Punhos com dobra'],
    care: 'Lavar a seco ou à mão, secar à sombra, passar em temperatura média.',
    fit: 'Caimento solto, ombro natural',
    category: 'camisa',
    department: 'masculino',
    unisex: true,
    isNew: true,
    tags: ['linho', 'verão', 'camisa'],
    optionKeys: ['color', 'size'],
    priceCents: 18900,
    costCents: 7200,
    images: [
      img('i-camisa-1', 'camisa', 'Camisa de linho marfim, peça em repouso', 'frente', 'Marfim'),
      img('i-camisa-2', 'camisa', 'Camisa de linho no modelo', 'corpo', 'Marfim'),
      img('i-camisa-3', 'camisa', 'Camisa de linho café, peça em repouso', 'frente', 'Café'),
    ],
    variants: [
      v('CAM-LIN-MAR-PP', 2, { color: 'Marfim', size: 'PP' }),
      v('CAM-LIN-MAR-P', 6, { color: 'Marfim', size: 'P' }),
      v('CAM-LIN-MAR-M', 8, { color: 'Marfim', size: 'M' }),
      v('CAM-LIN-MAR-G', 5, { color: 'Marfim', size: 'G' }),
      v('CAM-LIN-MAR-GG', 0, { color: 'Marfim', size: 'GG' }),
      v('CAM-LIN-CAF-P', 4, { color: 'Café', size: 'P' }),
      v('CAM-LIN-CAF-M', 3, { color: 'Café', size: 'M' }),
      v('CAM-LIN-CAF-G', 2, { color: 'Café', size: 'G' }),
    ],
  }),
  product({
    id: 'p-blazer-linho',
    slug: 'blazer-de-linho',
    name: 'Blazer de linho',
    brand: 'Bossa',
    description: 'Blazer de linho com um botão, ombro estruturado e bolsos de aba.',
    details: ['Linho e viscose', 'Forro leve', 'Um botão'],
    care: 'Lavar a seco.',
    fit: 'Caimento reto, cintura marcada',
    category: 'blazer',
    department: 'feminino',
    unisex: true,
    isNew: true,
    tags: ['alfaiataria', 'linho', 'blazer'],
    optionKeys: ['color', 'size'],
    priceCents: 48900,
    costCents: 19800,
    images: [img('i-blazer-1', 'blazer', 'Blazer de linho linho, peça em repouso'), img('i-blazer-2', 'blazer', 'Blazer de linho no modelo', 'corpo')],
    variants: [
      v('BLZ-LIN-LIN-P', 3, { color: 'Linho', size: 'P' }),
      v('BLZ-LIN-LIN-M', 4, { color: 'Linho', size: 'M' }),
      v('BLZ-LIN-LIN-G', 2, { color: 'Linho', size: 'G' }),
    ],
  }),
  product({
    id: 'p-camiseta-algodao',
    slug: 'camiseta-de-algodao',
    name: 'Camiseta de algodão',
    brand: 'Bossa',
    description: 'Camiseta de algodão penteado, gola redonda e corte reto.',
    details: ['Algodão penteado', 'Gola redonda reforçada'],
    care: 'Lavar a frio, secar à sombra.',
    fit: 'Caimento regular, gola redonda',
    category: 'camiseta',
    department: 'masculino',
    unisex: false,
    isNew: false,
    tags: ['básica', 'algodão'],
    optionKeys: ['color', 'size'],
    priceCents: 8900,
    costCents: 3100,
    images: [img('i-camiseta-1', 'camiseta', 'Camiseta de algodão em linho, peça em repouso')],
    variants: [
      v('CAMI-ALG-MAR-P', 9, { color: 'Marfim', size: 'P' }),
      v('CAMI-ALG-MAR-M', 12, { color: 'Marfim', size: 'M' }),
      v('CAMI-ALG-MAR-G', 7, { color: 'Marfim', size: 'G' }),
    ],
  }),
  product({
    id: 'p-calca-chino',
    slug: 'calca-chino',
    name: 'Calça chino',
    brand: 'Bossa',
    description: 'Calça chino de sarja leve, cintura com passadores e bolsos frontais.',
    details: ['Sarja de algodão', 'Cintura com passadores'],
    care: 'Lavar a frio, secar à sombra.',
    fit: 'Caimento reto, cós com passadores',
    category: 'calca',
    department: 'masculino',
    unisex: false,
    isNew: false,
    tags: ['chino', 'calça'],
    optionKeys: ['color', 'size'],
    priceCents: 19900,
    costCents: 7600,
    images: [img('i-chino-1', 'calca', 'Calça chino café, peça em repouso')],
    variants: [
      v('CHI-CAF-40', 4, { color: 'Café', size: '40' }),
      v('CHI-CAF-42', 5, { color: 'Café', size: '42' }),
      v('CHI-CAF-44', 1, { color: 'Café', size: '44' }),
    ],
  }),
  product({
    id: 'p-jaqueta-utilitaria',
    slug: 'jaqueta-utilitaria',
    name: 'Jaqueta utilitária',
    brand: 'Bossa',
    description: 'Jaqueta de sarja com bolsos de patch e fechamento por zíper.',
    details: ['Sarja de algodão', 'Zíper frontal'],
    care: 'Lavar a seco.',
    fit: 'Caimento folgado, sobre a roupa',
    category: 'jaqueta',
    department: 'masculino',
    unisex: false,
    isNew: true,
    tags: ['jaqueta', 'outono'],
    optionKeys: ['color', 'size'],
    priceCents: 35900,
    costCents: 14200,
    images: [img('i-jaqueta-1', 'camisa', 'Jaqueta utilitária, peça em repouso')],
    variants: [
      v('JAQ-UTI-CAF-M', 2, { color: 'Café', size: 'M' }),
      v('JAQ-UTI-CAF-G', 3, { color: 'Café', size: 'G' }),
    ],
  }),
  product({
    id: 'p-camisa-oxford',
    slug: 'camisa-oxford',
    name: 'Camisa oxford',
    brand: 'Bossa',
    description: 'Camisa oxford de algodão com colarinho de botão.',
    details: ['Oxford 100% algodão'],
    care: 'Lavar a frio, passar do avesso.',
    fit: 'Caimento regular, punhos simples',
    category: 'camisa',
    department: 'masculino',
    unisex: false,
    isNew: false,
    tags: ['camisa', 'oxford'],
    optionKeys: ['size'],
    priceCents: 16900,
    costCents: 5900,
    images: [img('i-oxford-1', 'camisa', 'Camisa oxford branca, peça em repouso')],
    variants: [
      v('OXF-BRA-P', 4, { size: 'P' }),
      v('OXF-BRA-M', 6, { size: 'M' }),
      v('OXF-BRA-G', 0, { size: 'G' }),
    ],
  }),
  product({
    id: 'p-calca-alfaiataria',
    slug: 'calca-de-alfaiataria',
    name: 'Calça de alfaiataria',
    brand: 'Bossa',
    description: 'Calça de alfaiataria de cintura alta e pernas largas.',
    details: ['Crepe leve', 'Cintura alta', 'Pregas frontais'],
    care: 'Lavar a seco.',
    fit: 'Caimento fluido, cintura alta',
    category: 'calca',
    department: 'feminino',
    unisex: false,
    isNew: true,
    tags: ['alfaiataria', 'calça'],
    optionKeys: ['color', 'size'],
    priceCents: 22900,
    costCents: 9100,
    images: [img('i-calca-alf-1', 'calca', 'Calça de alfaiataria café, peça em repouso'), img('i-calca-alf-2', 'calca', 'Calça de alfaiataria no modelo', 'corpo')],
    variants: [
      v('CAL-ALF-CAF-PP', 3, { color: 'Café', size: 'PP' }),
      v('CAL-ALF-CAF-P', 4, { color: 'Café', size: 'P' }),
      v('CAL-ALF-CAF-M', 5, { color: 'Café', size: 'M' }),
      v('CAL-ALF-CAF-G', 2, { color: 'Café', size: 'G' }),
    ],
  }),
  product({
    id: 'p-vestido-midi',
    slug: 'vestido-midi',
    name: 'Vestido midi',
    brand: 'Bossa',
    description: 'Vestido midi de alças finas, corte princesa e saia fluida.',
    details: ['Viscose', 'Alças finas', 'Forro interno'],
    care: 'Lavar a seco.',
    fit: 'Caimento solto, comprimento midi',
    category: 'vestido',
    department: 'feminino',
    unisex: false,
    isNew: false,
    tags: ['vestido', 'midi'],
    optionKeys: ['color', 'size'],
    priceCents: 25900,
    costCents: 10400,
    images: [img('i-vestido-1', 'vestido', 'Vestido midi café, peça em repouso'), img('i-vestido-2', 'vestido', 'Vestido midi no modelo', 'corpo')],
    variants: [
      v('VES-MID-CAF-P', 4, { color: 'Café', size: 'P' }),
      v('VES-MID-CAF-M', 3, { color: 'Café', size: 'M' }),
      v('VES-MID-CAF-G', 1, { color: 'Café', size: 'G' }),
    ],
  }),
  product({
    id: 'p-blusa-seda',
    slug: 'blusa-de-seda',
    name: 'Blusa de seda',
    brand: 'Bossa',
    description: 'Blusa de seda com decote em V e manga longa de punho fechado.',
    details: ['Seda 100%'],
    care: 'Lavar a seco.',
    fit: 'Caimento leve, manga ajustada',
    category: 'blusa',
    department: 'feminino',
    unisex: false,
    isNew: false,
    tags: ['seda', 'blusa'],
    optionKeys: ['color', 'size'],
    priceCents: 17900,
    costCents: 6300,
    images: [img('i-blusa-1', 'camisa', 'Blusa de seda marfim, peça em repouso')],
    variants: [
      v('BLU-SED-MAR-P', 5, { color: 'Marfim', size: 'P' }),
      v('BLU-SED-MAR-M', 2, { color: 'Marfim', size: 'M' }),
    ],
  }),
  product({
    id: 'p-cardigan-la',
    slug: 'cardigan-de-la',
    name: 'Cardigã de lã',
    brand: 'Bossa',
    description: 'Cardigã de lã fina com fechamento frontal em botões.',
    details: ['Lã merino', 'Botões de madeira'],
    care: 'Lavar a seco ou à mão, secar na horizontal.',
    fit: 'Caimento solto, abotoamento frontal',
    category: 'malha',
    department: 'masculino',
    unisex: true,
    isNew: true,
    tags: ['lã', 'malha', 'inverno'],
    optionKeys: ['color', 'size'],
    priceCents: 27900,
    costCents: 11200,
    images: [img('i-cardigan-1', 'camisa', 'Cardigã de lã marfim, peça em repouso')],
    variants: [
      v('CAR-LA-MAR-P', 2, { color: 'Marfim', size: 'P' }),
      v('CAR-LA-MAR-M', 4, { color: 'Marfim', size: 'M' }),
      v('CAR-LA-MAR-G', 3, { color: 'Marfim', size: 'G' }),
    ],
  }),
  product({
    id: 'p-relogio-aco',
    slug: 'relogio-aco',
    name: 'Relógio de aço',
    brand: 'Bossa',
    description: 'Relógio de aço inoxidável com mostrador creme e vidro de safira.',
    details: ['Aço inoxidável', 'Diâmetro 38 mm', 'Resistente à água 50 m'],
    care: 'Evitar contato com perfume direto. Trocar a bateria em assistência.',
    category: 'relogio',
    department: 'complementos',
    unisex: true,
    isNew: false,
    tags: ['relógio', 'aço'],
    material: 'Aço inoxidável',
    diameterMm: 38,
    optionKeys: ['color'],
    priceCents: 92900,
    costCents: 38000,
    images: [img('i-relogio-1', 'relogio', 'Relógio de aço, peça em repouso'), img('i-relogio-2', 'relogio', 'Relógio de aço no pulso', 'corpo')],
    variants: [
      v('REL-ACO-PRA', 3, { color: 'Prata' }),
      v('REL-ACO-OUR', 1, { color: 'Ouro' }),
    ],
  }),
  product({
    id: 'p-relogio-couro',
    slug: 'relogio-couro',
    name: 'Relógio de couro',
    brand: 'Bossa',
    description: 'Relógio com pulseira de couro café e caixa de aço escovado.',
    details: ['Caixa de aço escovado', 'Pulseira de couro', 'Diâmetro 40 mm'],
    care: 'Evitar umidade excessiva na pulseira.',
    category: 'relogio',
    department: 'complementos',
    unisex: true,
    isNew: false,
    tags: ['relógio', 'couro'],
    material: 'Aço e couro',
    diameterMm: 40,
    optionKeys: ['color'],
    priceCents: 68900,
    costCents: 26500,
    images: [img('i-relogio-c-1', 'relogio', 'Relógio de couro café, peça em repouso')],
    variants: [v('REL-COU-CAF', 6, { color: 'Café' })],
  }),
  product({
    id: 'p-perfume-cafe',
    slug: 'perfume-cafe-amadeirado',
    name: 'Perfume café amadeirado',
    brand: 'Bossa',
    description: 'Eau de parfum amadeirada com notas de cacau, vetiver e âmbar.',
    details: ['Eau de parfum', 'Notas de cacau, vetiver e âmbar'],
    care: 'Guardar longe do calor e da luz direta.',
    category: 'perfume',
    department: 'complementos',
    unisex: true,
    isNew: true,
    tags: ['perfume', 'amadeirado', 'cacau'],
    olfactoryFamily: 'Amadeirado',
    optionKeys: ['volume'],
    priceCents: 45900,
    costCents: 13800,
    images: [img('i-perfume-1', 'perfume', 'Frasco de perfume café, peça em repouso')],
    variants: [
      v('PER-CAF-50', 10, { volume: '50 ml' }),
      v('PER-CAF-100', 4, { volume: '100 ml' }),
    ],
  }),
  product({
    id: 'p-perfume-marfim',
    slug: 'perfume-marfim-floral',
    name: 'Perfume marfim floral',
    brand: 'Bossa',
    description: 'Eau de toilette floral e leve, com notas de linho, pera e flor de laranjeira.',
    details: ['Eau de toilette', 'Notas de linho, pera e flor de laranjeira'],
    care: 'Guardar longe do calor e da luz direta.',
    category: 'perfume',
    department: 'complementos',
    unisex: true,
    isNew: false,
    tags: ['perfume', 'floral', 'linho'],
    olfactoryFamily: 'Floral',
    optionKeys: ['volume'],
    priceCents: 39900,
    costCents: 11600,
    images: [img('i-perfume-2', 'perfume', 'Frasco de perfume marfim, peça em repouso')],
    variants: [
      v('PER-MAR-50', 7, { volume: '50 ml' }),
      v('PER-MAR-100', 0, { volume: '100 ml' }),
    ],
  }),
  product({
    id: 'p-bolsa-couro',
    slug: 'bolsa-de-couro',
    name: 'Bolsa de couro',
    brand: 'Bossa',
    description: 'Bolsa de couro caramelo com alça de mão e alça transversal removível.',
    details: ['Couro legítimo', 'Forro em algodão', 'Alça removível'],
    care: 'Limpar com pano seco. Evitar água.',
    category: 'bolsa',
    department: 'complementos',
    unisex: false,
    isNew: false,
    tags: ['bolsa', 'couro'],
    optionKeys: ['color'],
    priceCents: 24900,
    costCents: 9800,
    images: [img('i-bolsa-1', 'bolsa', 'Bolsa de couro caramelo, peça em repouso'), img('i-bolsa-2', 'bolsa', 'Bolsa de couro no ombro', 'corpo')],
    variants: [
      v('BOL-COU-CAR', 4, { color: 'Caramelo' }),
      v('BOL-COU-CAF', 2, { color: 'Café' }),
    ],
  }),
  product({
    id: 'p-cinto-couro',
    slug: 'cinto-de-couro',
    name: 'Cinto de couro',
    brand: 'Bossa',
    description: 'Cinto de couro com fivela de aço escovado.',
    details: ['Couro vegetal', 'Fivela de aço escovado'],
    care: 'Limpar com pano úmido e secar à sombra.',
    category: 'cinto',
    department: 'complementos',
    unisex: true,
    isNew: false,
    tags: ['cinto', 'couro'],
    optionKeys: ['color', 'size'],
    priceCents: 12900,
    costCents: 4300,
    images: [img('i-cinto-1', 'cinto', 'Cinto de couro café, peça em repouso')],
    variants: [
      v('CIN-COU-CAF-90', 5, { color: 'Café', size: '90' }),
      v('CIN-COU-CAF-100', 3, { color: 'Café', size: '100' }),
    ],
  }),
  product({
    id: 'p-colar-ouro',
    slug: 'colar-dourado',
    name: 'Colar dourado',
    brand: 'Bossa',
    description: 'Colar curto com pingente redondo. Peça de demonstração para o look.',
    details: ['Metal com acabamento dourado', 'Comprimento 42 cm'],
    care: 'Guardar seco, longe de perfume.',
    category: 'acessorio',
    department: 'complementos',
    unisex: true,
    isNew: true,
    tags: ['colar', 'acessório'],
    optionKeys: ['size'],
    priceCents: 15900,
    costCents: 4800,
    images: [img('i-colar-1', 'acessorio', 'Colar dourado, peça em recorte')],
    variants: [
      v('COL-OUR-42', 5, { size: '42 cm' }),
      v('COL-OUR-48', 3, { size: '48 cm' }),
    ],
  }),
];

export const SEED_LOOKS: Look[] = [
  {
    id: 'look-linho',
    title: 'Linho ao sol',
    alt: 'Look de demonstração com camisa de linho, calça, relógio e colar',
    art: 'camisa',
    src: '/media/demo/look-linho.png',
    published: true,
    mobileChecked: true,
    order: 1,
    hotspots: [
      { n: 1, productId: 'p-camisa-linho', x: 0.46, y: 0.38, mobile: { x: 0.48, y: 0.4 } },
      { n: 2, productId: 'p-calca-alfaiataria', x: 0.48, y: 0.68, mobile: { x: 0.5, y: 0.7 } },
      { n: 3, productId: 'p-relogio-aco', x: 0.68, y: 0.42, mobile: { x: 0.7, y: 0.44 } },
      { n: 4, productId: 'p-colar-ouro', x: 0.5, y: 0.26, mobile: { x: 0.52, y: 0.28 } },
    ],
  },
  {
    id: 'look-alfaiataria',
    title: 'Alfaiataria leve',
    alt: 'Modelo com blazer de linho e vestido midi',
    art: 'blazer',
    src: '/media/demo/look-alfaiataria.png',
    published: true,
    mobileChecked: true,
    order: 2,
    hotspots: [
      { n: 1, productId: 'p-blazer-linho', x: 0.4, y: 0.3 },
      { n: 2, productId: 'p-vestido-midi', x: 0.5, y: 0.62 },
    ],
  },
];

export const SEED_HERO = [
  { id: 'hero-1', productId: 'p-camisa-linho', order: 1, alt: 'Camisa de linho, peça em destaque', published: true },
  { id: 'hero-2', productId: 'p-calca-alfaiataria', order: 2, alt: 'Calça de alfaiataria', published: true },
  { id: 'hero-3', productId: 'p-relogio-aco', order: 3, alt: 'Relógio de aço', published: true },
  { id: 'hero-4', productId: 'p-perfume-cafe', order: 4, alt: 'Perfume café amadeirado', published: true },
];

interface SeedUserSpec {
  id: string;
  name: string;
  email: string;
  roles: Role[];
}

const DEV_PASSWORD = 'bossa-dev-2026';

/** Contas de demonstração. Senha de desenvolvimento, só para a prévia local. */
export const DEV_ACCOUNTS: SeedUserSpec[] = [
  { id: 'u-cliente-demo', name: 'Cliente demonstração', email: 'cliente@demo.bossa.local', roles: ['cliente'] },
  { id: 'u-gestao-demo', name: 'Gestão demonstração', email: 'gestao@demo.bossa.local', roles: ['gestao'] },
  { id: 'u-expedicao-demo', name: 'Expedição demonstração', email: 'expedicao@demo.bossa.local', roles: ['expedicao'] },
  { id: 'u-estudio-demo', name: 'Estúdio demonstração', email: 'estudio@demo.bossa.local', roles: ['estudio'] },
];

export const DEV_PASSWORD_FOR_PREVIEW = DEV_PASSWORD;

function demoCustomer(id: string, name: string, email: string): Omit<UserAccount, 'passwordHash'> {
  return {
    id,
    name,
    email,
    roles: ['cliente'],
    favorites: [],
    addresses: [
      {
        id: `${id}-addr`,
        label: 'Casa',
        cep: '50050000',
        street: 'Rua da Aurora',
        number: '120',
        district: 'Boa Vista',
        city: 'Recife',
        uf: 'PE',
      },
    ],
    createdAt: NOW,
  };
}

function seedOrder(
  number: number,
  customer: ReturnType<typeof demoCustomer>,
  lines: { productId: string; variantId: string; qty: number }[],
  paymentStatus: Order['payment']['status'],
  fulfillment: Order['fulfillment'],
  method: Order['payment']['method'],
): Order {
  const items = lines.map((l) => {
    const p = SEED_PRODUCTS.find((x) => x.id === l.productId)!;
    const variant = p.variants.find((x) => x.sku === l.variantId)!;
    const optionsLabel = [variant.color, variant.size, variant.volume].filter(Boolean).join(' · ');
    return {
      productId: p.id,
      variantId: variant.sku,
      sku: variant.sku,
      name: p.name,
      optionsLabel,
      unitPriceCents: p.priceCents,
      qty: l.qty,
    };
  });
  const subtotalCents = items.reduce((acc, i) => acc + i.unitPriceCents * i.qty, 0);
  const shippingCents = COMMERCIAL_DEFAULTS.localDeliveryCents;
  return {
    id: `ord-${number}`,
    number,
    customerId: customer.id,
    customerName: customer.name,
    items,
    subtotalCents,
    discountCents: 0,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
    address: customer.addresses[0],
    shippingLabel: 'Entrega local no Recife',
    payment: {
      method,
      status: paymentStatus,
      providerRef: `sim-${number}`,
      idempotencyKey: `seed-${number}`,
      pixCopyPaste: method === 'pix' && paymentStatus === 'pendente' ? '00020126-simulado-dev' : undefined,
      expiresAt: method === 'pix' && paymentStatus === 'pendente' ? '2026-12-23T12:00:00.000Z' : undefined,
    },
    fulfillment,
    stockConsumed: paymentStatus === 'aprovado',
    reconciliationNeeded: false,
    needsProtection: false,
    trackingCode: fulfillment === 'enviado' || fulfillment === 'entregue' ? 'BR-DEMO-0001' : undefined,
    packing: { checkedSkus: [], photos: [], released: false },
    events: [{ at: NOW, actor: 'sistema', text: 'Pedido criado (dados de demonstração)' }],
    createdAt: NOW,
    updatedAt: NOW,
  };
}

export function createSeedState(): StoreState {
  const ana = demoCustomer('u-ana', 'Ana Lima', 'ana.lima@demo.bossa.local');
  const lucas = demoCustomer('u-lucas', 'Lucas Alves', 'lucas.alves@demo.bossa.local');
  const julia = demoCustomer('u-julia', 'Júlia Costa', 'julia.costa@demo.bossa.local');

  const orders: Order[] = [
    seedOrder(1040, julia, [{ productId: 'p-bolsa-couro', variantId: 'BOL-COU-CAF', qty: 1 }], 'pendente', 'a_separar', 'pix'),
    seedOrder(1041, lucas, [{ productId: 'p-cinto-couro', variantId: 'CIN-COU-CAF-90', qty: 1 }], 'aprovado', 'enviado', 'cartao'),
    seedOrder(1042, ana, [{ productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 1 }], 'aprovado', 'em_separacao', 'pix'),
  ];

  const accounts: UserAccount[] = [ana, lucas, julia].map((c) => ({ ...c, passwordHash: '' }));
  const contentJobs: ContentJob[] = [
    {
      id: 'job-camisa-1',
      productId: 'p-camisa-linho',
      channels: ['instagram', 'tiktok'],
      format: 'video_vertical',
      status: 'pronto_para_revisao',
      versions: [
        {
          id: 'job-camisa-1-v1',
          caption: 'Camisa de linho em marfim. Conheça a nova coleção.',
          assetAlt: 'Modelo com camisa de linho marfim em vídeo vertical',
          art: 'camisa',
          createdAt: NOW,
        },
      ],
      regenerationsUsed: 0,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const campaigns: Campaign[] = [
    {
      id: 'camp-linho-google',
      name: 'Camisa de linho · pesquisa',
      channel: 'google_ads',
      productId: 'p-camisa-linho',
      objective: 'Vendas de camisas de linho',
      audience: 'Recife e região metropolitana',
      dailyBudgetCents: 0,
      status: 'rascunho',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  const audit: AuditEntry[] = [{ at: NOW, actor: 'sistema', area: 'config', text: 'Dados de demonstração carregados' }];

  return {
    products: SEED_PRODUCTS,
    looks: SEED_LOOKS,
    hero: SEED_HERO,
    users: accounts,
    orders,
    nextOrderNumber: 1043,
    coupons: [],
    contentJobs,
    campaigns,
    settings: {
      ...COMMERCIAL_DEFAULTS,
      localDeliveryCep: { ...COMMERCIAL_DEFAULTS.localDeliveryCep },
      defaultMarginPercent: 30,
    },
    processedWebhookEvents: [],
    audit,
    sessions: [],
    messages: [],
    exchanges: [],
    financeEntries: [],
    stockMovements: [],
  };
}

/** Cria as contas de demonstração com senha. Só é chamado quando a prévia local está habilitada. */
export function buildDevAccounts(): UserAccount[] {
  const passwordHash = hashPassword(DEV_PASSWORD);
  return DEV_ACCOUNTS.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    passwordHash,
    roles: a.roles,
    favorites: [],
    addresses: [],
    createdAt: NOW,
  }));
}
