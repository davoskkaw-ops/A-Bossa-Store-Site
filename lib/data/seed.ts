// Dados de demonstração. Produtos, preços e clientes são FICTÍCIOS e servem para revisar a prévia.
// Os preços dos exemplos do guia (camisa R$ 189, bolsa R$ 249, calça R$ 229, vestido R$ 259) foram
// mantidos para conferência com as telas de referência.
//
// Fotografias: são as fotos das telas de referência do guia, ampliadas (docs/PENDENCIAS.md, seção 9).
// Ficam marcadas como foto de exemplo (placeholder: true) até a equipe enviar a foto real pelo painel.
// Peça sem fotografia correspondente fica em rascunho: a vitrine nunca mostra a foto de outra peça.
import { hashPassword } from '@/lib/auth/password';
import { COMMERCIAL_DEFAULTS } from '@/lib/config/brand';
import type {
  ArtKind,
  AuditEntry,
  Campaign,
  ContentJob,
  Look,
  Order,
  Product,
  ProductImage,
  Role,
  StoreState,
  UserAccount,
  Variant,
} from './types';

const NOW = '2026-12-23T09:00:00.000Z';

/** Linha de imagem sem fotografia (peças em rascunho, à espera da foto). */
function img(id: string, art: ArtKind, alt: string, kind: 'frente' | 'corpo' = 'frente'): ProductImage {
  return { id, kind, alt, art, placeholder: true };
}

/** Fotografia de exemplo: `arquivo` é o caminho dentro de /fotos, sem tamanho nem extensão. */
function foto(
  id: string,
  art: ArtKind,
  arquivo: string,
  alt: string,
  extra: Partial<Pick<ProductImage, 'kind' | 'color' | 'recorte'>> = {},
): ProductImage {
  return { id, kind: 'frente', alt, art, placeholder: true, src: `/fotos/${arquivo}`, ...extra };
}

function v(sku: string, stock: number, opts: { color?: string; size?: string; volume?: string }): Variant {
  return { sku, stock, reserved: 0, ...opts };
}

function product(
  p: Omit<Product, 'createdAt' | 'updatedAt' | 'status' | 'variants'> & { variants: Variant[]; status?: Product['status'] },
): Product {
  return { status: 'publicado', createdAt: NOW, updatedAt: NOW, ...p };
}

/** Peça ainda sem fotografia: fica fora da vitrine até a foto chegar pelo painel. */
const SEM_FOTO = { status: 'rascunho' } as const;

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
      foto('i-camisa-1', 'camisa', 'camisa-de-linho/repouso', 'Camisa de linho marfim em repouso, mangas dobradas', { color: 'Marfim' }),
      foto('i-camisa-2', 'camisa', 'camisa-de-linho/corpo', 'Modelo com a camisa de linho marfim e calça de alfaiataria areia', { kind: 'corpo', color: 'Marfim' }),
      foto('i-camisa-3', 'camisa', 'camisa-de-linho/recorte', 'Camisa de linho marfim, da gola à barra', { color: 'Marfim', recorte: true }),
      foto('i-camisa-4', 'camisa', 'camisa-de-linho/mangas', 'Camisa de linho marfim com as mangas dobradas', { color: 'Marfim' }),
      foto('i-camisa-5', 'camisa', 'camisa-de-linho/areia', 'Camisa de linho areia dobrada, etiqueta Bossa na gola', { color: 'Areia' }),
      foto('i-camisa-6', 'camisa', 'camisa-de-linho/recorte-areia', 'Camisa de linho areia, da gola à barra', { color: 'Areia', recorte: true }),
      foto('i-camisa-7', 'camisa', 'camisa-de-linho/recorte-cafe', 'Camisa de linho café, da gola à barra', { color: 'Café', recorte: true }),
    ],
    variants: [
      v('CAM-LIN-MAR-PP', 2, { color: 'Marfim', size: 'PP' }),
      v('CAM-LIN-MAR-P', 6, { color: 'Marfim', size: 'P' }),
      v('CAM-LIN-MAR-M', 8, { color: 'Marfim', size: 'M' }),
      v('CAM-LIN-MAR-G', 5, { color: 'Marfim', size: 'G' }),
      v('CAM-LIN-MAR-GG', 0, { color: 'Marfim', size: 'GG' }),
      v('CAM-LIN-ARE-P', 3, { color: 'Areia', size: 'P' }),
      v('CAM-LIN-ARE-M', 4, { color: 'Areia', size: 'M' }),
      v('CAM-LIN-ARE-G', 2, { color: 'Areia', size: 'G' }),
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
    images: [
      foto('i-blazer-1', 'blazer', 'blazer-de-linho/recorte', 'Blazer de linho na cor linho, de um botão, da lapela à barra', { color: 'Linho', recorte: true }),
      foto('i-blazer-2', 'blazer', 'blazer-de-linho/corpo', 'Modelo com o blazer de linho sobre os ombros', { kind: 'corpo', color: 'Linho' }),
      foto('i-blazer-3', 'blazer', 'blazer-de-linho/cadeira', 'Blazer de linho apoiado em uma cadeira de palhinha', { color: 'Linho' }),
    ],
    variants: [
      v('BLZ-LIN-LIN-P', 3, { color: 'Linho', size: 'P' }),
      v('BLZ-LIN-LIN-M', 4, { color: 'Linho', size: 'M' }),
      v('BLZ-LIN-LIN-G', 2, { color: 'Linho', size: 'G' }),
    ],
  }),
  product({
    ...SEM_FOTO,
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
    ...SEM_FOTO,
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
    ...SEM_FOTO,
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
    ...SEM_FOTO,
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
    images: [
      foto('i-calca-alf-1', 'calca', 'calca-de-alfaiataria/corpo', 'Modelo com a calça de alfaiataria café, de cintura alta e pernas largas', { kind: 'corpo', color: 'Café' }),
      foto('i-calca-alf-2', 'calca', 'calca-de-alfaiataria/detalhe', 'Calça de alfaiataria café no corpo, da cintura à barra', { kind: 'corpo', color: 'Café' }),
    ],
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
    description: 'Vestido midi de alças largas, decote reto, corte princesa e saia fluida.',
    details: ['Viscose', 'Alças largas', 'Forro interno'],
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
    images: [
      foto('i-vestido-1', 'vestido', 'vestido-midi/repouso', 'Vestido midi café em repouso, alças largas e saia evasê', { color: 'Café' }),
      foto('i-vestido-2', 'vestido', 'vestido-midi/corpo', 'Modelo com o vestido midi café e sandálias de salto', { kind: 'corpo', color: 'Café' }),
    ],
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
    description: 'Blusa de seda com gola de camisa e botões encapados, de brilho acetinado.',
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
    images: [foto('i-blusa-1', 'camisa', 'blusa-de-seda/dobrada', 'Blusa de seda marfim dobrada, gola de camisa', { color: 'Marfim' })],
    variants: [
      v('BLU-SED-MAR-P', 5, { color: 'Marfim', size: 'P' }),
      v('BLU-SED-MAR-M', 2, { color: 'Marfim', size: 'M' }),
    ],
  }),
  product({
    id: 'p-polo-algodao',
    slug: 'polo-de-algodao',
    name: 'Polo de algodão',
    brand: 'Bossa',
    description: 'Polo de algodão piquê com gola canelada e abertura de dois botões.',
    details: ['Algodão piquê', 'Gola e punhos canelados', 'Dois botões'],
    care: 'Lavar a frio, secar à sombra.',
    fit: 'Caimento regular, manga curta',
    category: 'camiseta',
    department: 'masculino',
    unisex: false,
    isNew: true,
    tags: ['polo', 'algodão', 'piquê'],
    optionKeys: ['color', 'size'],
    priceCents: 14900,
    costCents: 5400,
    images: [foto('i-polo-1', 'camiseta', 'polo-de-algodao/dobrada', 'Polo de algodão café dobrada, gola canelada', { color: 'Café' })],
    variants: [
      v('POL-ALG-CAF-P', 5, { color: 'Café', size: 'P' }),
      v('POL-ALG-CAF-M', 7, { color: 'Café', size: 'M' }),
      v('POL-ALG-CAF-G', 4, { color: 'Café', size: 'G' }),
      v('POL-ALG-CAF-GG', 2, { color: 'Café', size: 'GG' }),
    ],
  }),
  product({
    ...SEM_FOTO,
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
    description: 'Relógio de aço inoxidável com banho dourado, caixa retangular, mostrador creme e vidro de safira.',
    details: ['Aço inoxidável com banho dourado', 'Caixa retangular de 38 mm', 'Resistente à água 50 m'],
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
    needsProtection: true,
    images: [foto('i-relogio-1', 'relogio', 'relogio-aco/pedra', 'Relógio de aço dourado, de caixa retangular, apoiado em uma pedra clara', { color: 'Ouro' })],
    variants: [v('REL-ACO-OUR', 4, { color: 'Ouro' })],
  }),
  product({
    ...SEM_FOTO,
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
    needsProtection: true,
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
    needsProtection: true,
    images: [foto('i-perfume-1', 'perfume', 'perfume-cafe-amadeirado/recorte', 'Frasco quadrado do perfume café amadeirado, líquido âmbar e tampa escura', { recorte: true })],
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
    description: 'Eau de parfum floral e leve, com notas de linho, pera e flor de laranjeira.',
    details: ['Eau de parfum', 'Notas de linho, pera e flor de laranjeira'],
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
    needsProtection: true,
    images: [
      foto('i-perfume-2', 'perfume', 'perfume-marfim-floral/pedra', 'Frasco do perfume marfim floral com rótulo Bossa, ao lado de uma pedra clara'),
      foto('i-perfume-3', 'perfume', 'perfume-marfim-floral/recorte', 'Frasco do perfume marfim floral, rótulo Bossa eau de parfum 100 ml', { recorte: true }),
    ],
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
    description: 'Bolsa de couro macio com alça de ombro presa por argolas douradas.',
    details: ['Couro legítimo', 'Forro em algodão', 'Alça de ombro com argolas'],
    care: 'Limpar com pano seco. Evitar água.',
    category: 'bolsa',
    department: 'complementos',
    unisex: false,
    isNew: false,
    tags: ['bolsa', 'couro'],
    optionKeys: ['color'],
    priceCents: 24900,
    costCents: 9800,
    images: [
      foto('i-bolsa-1', 'bolsa', 'bolsa-de-couro/recorte', 'Bolsa de couro caramelo com alça de ombro, vista de três quartos', { color: 'Caramelo', recorte: true }),
      foto('i-bolsa-2', 'bolsa', 'bolsa-de-couro/frente', 'Bolsa de couro caramelo, vista de frente', { color: 'Caramelo' }),
      foto('i-bolsa-3', 'bolsa', 'bolsa-de-couro/recorte-cafe', 'Bolsa de couro café com alça de ombro, vista de três quartos', { color: 'Café', recorte: true }),
    ],
    variants: [
      v('BOL-COU-CAR', 4, { color: 'Caramelo' }),
      v('BOL-COU-CAF', 2, { color: 'Café' }),
    ],
  }),
  product({
    ...SEM_FOTO,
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
];

// Looks: recortes de corpo inteiro das fotos de referência. As posições dos números foram medidas sobre cada recorte.
export const SEED_LOOKS: Look[] = [
  {
    id: 'look-vestido',
    title: 'Vestido midi',
    alt: 'Modelo de corpo inteiro com o vestido midi café e sandálias de salto',
    art: 'vestido',
    src: '/fotos/looks/vestido',
    corpoInteiro: true,
    published: true,
    mobileChecked: true,
    order: 1,
    hotspots: [{ n: 1, productId: 'p-vestido-midi', x: 0.5, y: 0.4 }],
  },
  {
    id: 'look-linho',
    title: 'Linho ao sol',
    alt: 'Modelo de corpo inteiro com camisa de linho marfim, calça de alfaiataria café e bolsa de couro caramelo',
    art: 'camisa',
    src: '/fotos/looks/linho',
    corpoInteiro: true,
    published: true,
    mobileChecked: true,
    order: 2,
    hotspots: [
      { n: 1, productId: 'p-camisa-linho', x: 0.455, y: 0.247, thumb: '/fotos/looks/linho-1' },
      { n: 2, productId: 'p-calca-alfaiataria', x: 0.266, y: 0.6175, thumb: '/fotos/looks/linho-2' },
      { n: 3, productId: 'p-bolsa-couro', x: 0.832, y: 0.665, thumb: '/fotos/looks/linho-3' },
    ],
  },
  {
    id: 'look-camisa',
    title: 'Camisa e alfaiataria',
    alt: 'Modelo com a camisa de linho marfim por dentro de uma calça de alfaiataria areia',
    art: 'camisa',
    src: '/fotos/looks/camisa',
    // A foto de referência mostra a modelo até a coxa: a de corpo inteiro é pendência (docs/PENDENCIAS.md).
    corpoInteiro: false,
    published: true,
    mobileChecked: true,
    order: 3,
    hotspots: [{ n: 1, productId: 'p-camisa-linho', x: 0.47, y: 0.52 }],
  },
];

// Abertura: um recorte transparente por momento. A foto de referência do relógio corta a pulseira na base;
// por isso a borda inferior do recorte se dissolve no fundo (fundeBase) até chegar a foto do objeto inteiro.
export const SEED_HERO = [
  { id: 'hero-1', productId: 'p-blazer-linho', order: 1, alt: 'Blazer de linho', published: true, src: '/fotos/blazer-de-linho/recorte', escala: 1 },
  { id: 'hero-2', productId: 'p-relogio-aco', order: 2, alt: 'Relógio de aço dourado', published: true, src: '/fotos/relogio-aco/recorte', escala: 0.86, fundeBase: true },
  { id: 'hero-3', productId: 'p-perfume-cafe', order: 3, alt: 'Perfume café amadeirado', published: true, src: '/fotos/perfume-cafe-amadeirado/recorte', escala: 0.62 },
  { id: 'hero-4', productId: 'p-bolsa-couro', order: 4, alt: 'Bolsa de couro caramelo', published: true, src: '/fotos/bolsa-de-couro/recorte', escala: 0.72 },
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
    restockRequests: [],
    looks: SEED_LOOKS,
    hero: SEED_HERO,
    users: accounts,
    orders,
    orderEmails: [],
    customerFiles: [],
    nextOrderNumber: 1043,
    photoAccesses: [],
    coupons: [],
    contentJobs,
    campaigns,
    settings: { ...COMMERCIAL_DEFAULTS, localDeliveryCep: { ...COMMERCIAL_DEFAULTS.localDeliveryCep } },
    processedWebhookEvents: [],
    audit,
    sessions: [],
    pendingEntries: [],
    accessAttempts: [],
    accountFailures: [],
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
