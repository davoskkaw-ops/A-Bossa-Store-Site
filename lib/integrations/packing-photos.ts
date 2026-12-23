// Fotos do registro de expedição. O armazenamento privado ainda não está ligado.
// Fora de produção (ou com BOSSA_PREVIEW=1), a prévia guarda a imagem comprimida no estado, e a tela
// identifica isso como simulação. Em produção nenhuma foto é gravada: a ação recusa com mensagem clara.
export function fotosDisponiveis(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1';
}
