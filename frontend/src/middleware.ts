import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { decidirRota, lerSessao } from '@/src/lib/sessao.mjs';

// Decide só a navegação. A autorização de verdade é da API.
export function middleware(request: NextRequest) {
  const token = request.cookies.get('authToken')?.value;
  const sessao = lerSessao(token);
  const destino = decidirRota(request.nextUrl.pathname, sessao);

  const response = destino
    ? NextResponse.redirect(new URL(destino, request.url))
    : NextResponse.next();

  // Cookie vencido ou ilegível é removido; "userRole" é de versões anteriores.
  if (token && !sessao) response.cookies.delete('authToken');
  if (request.cookies.has('userRole')) response.cookies.delete('userRole');

  return response;
}

export const config = {
  matcher: [
    '/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
