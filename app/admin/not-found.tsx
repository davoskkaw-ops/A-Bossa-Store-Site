import Link from 'next/link';
import { PageHead } from '@/components/admin/ui';

export default function NaoEncontradoNoPainel() {
  return (
    <>
      <PageHead titulo="Registro não encontrado" texto="Ele pode ter sido apagado ou o endereço está incompleto." />
      <Link href="/admin/pedidos" className="btn">Ver pedidos</Link>
    </>
  );
}
