// Leva às áreas internas o endereço que a pessoa pediu. Os layouts do painel e do estúdio conferem o acesso antes da
// página e não sabem em que endereço estão: sem isto, quem abre /admin/pedidos sem sessão entraria e cairia em /admin.
// Não decide acesso: quem decide são as guardas no servidor.
import { NextResponse, type NextRequest } from 'next/server';
import { CABECALHO_DO_ENDERECO } from '@/lib/auth/safe-next';

export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set(CABECALHO_DO_ENDERECO, `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/admin/:path*', '/estudio/:path*'] };
