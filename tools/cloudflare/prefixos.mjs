// Pastas de public/ que a loja pública serve a partir do Workers KV (chave = caminho público).
// Usado pela entrada do Worker, pelo gerador dos estáticos e pelo envio dos arquivos.
export const PREFIXOS_KV = ['/fotos/', '/bandeiras/'];

// Pasta do build que também vem do KV: as fontes. Elas já são comprimidas (woff2), então embutidas no script
// custavam o tamanho inteiro no limite de 3 MiB do plano gratuito. O nome leva a marca do conteúdo.
export const PREFIXOS_KV_DO_BUILD = ['/_next/static/media/'];
