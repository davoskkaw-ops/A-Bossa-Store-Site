import { CascaDaLoja } from '@/components/site/CascaDaLoja';

export default function LojaLayout({ children }: { children: React.ReactNode }) {
  return <CascaDaLoja>{children}</CascaDaLoja>;
}
