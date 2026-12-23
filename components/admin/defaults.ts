// Valores iniciais de formulários do painel. Arquivo sem 'use client' para poder ser lido pelas páginas.
import type { ProdutoInput } from '@/lib/services/admin-catalog';

export const FORMULARIO_VAZIO: ProdutoInput = {
  name: '',
  brand: 'Bossa',
  description: '',
  details: '',
  care: '',
  fit: '',
  olfactoryFamily: '',
  material: '',
  diameterMm: '',
  category: 'camisa',
  department: 'feminino',
  unisex: false,
  isNew: false,
  tags: '',
  optionKeys: ['size'],
  priceText: '',
  costText: '',
  unitExpenseText: '',
  status: 'rascunho',
  variants: [{ sku: '', color: '', size: '', volume: '', stock: 0, weightText: '', dimensionsText: '', minStockText: '' }],
  images: [{ alt: '', art: 'camisa', kind: 'frente', placeholder: true }],
  motivoEstoque: '',
};
