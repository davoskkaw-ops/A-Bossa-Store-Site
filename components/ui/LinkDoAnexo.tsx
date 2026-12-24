// Nome do arquivo anexado, com o caminho privado para abrir. Registro antigo, sem arquivo guardado, mostra só o nome.
import type { AttachmentRef } from '@/lib/data/types';
import { tamanhoEmTexto } from '@/lib/domain/atendimento';

export function LinkDoAnexo({ anexo, className }: { anexo: AttachmentRef; className?: string }) {
  const texto = `${anexo.name} (${tamanhoEmTexto(anexo.sizeBytes)})`;
  if (!anexo.fileId) return <>{texto}. O arquivo não ficou guardado.</>;
  return (
    <a href={`/api/anexos/${anexo.fileId}`} target="_blank" rel="noreferrer" className={className}>
      {texto}
      <span className="sr-only">, abre em outra aba</span>
    </a>
  );
}
