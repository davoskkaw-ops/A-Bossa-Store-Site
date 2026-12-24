'use client';

import styles from '@/app/admin/admin.module.css';

/** Gera o CSV no navegador a partir das linhas já exibidas. Separador ponto e vírgula, para planilhas em português. */
export function CsvButton({ nome, cabecalho, linhas }: { nome: string; cabecalho: string[]; linhas: (string | number)[][] }) {
  function baixar() {
    const escapa = (v: string | number) => {
      const s = String(v).replace(/"/g, '""');
      return /[;"\n]/.test(s) ? `"${s}"` : s;
    };
    const texto = [cabecalho, ...linhas].map((l) => l.map(escapa).join(';')).join('\r\n');
    const blob = new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  return (
    <button type="button" className={styles.linkAcao} onClick={baixar}>
      Exportar CSV
    </button>
  );
}
