'use client';

import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { TextField } from '@/components/store/Field';
import { MEIOS_DE_PAGAMENTO, mesmosMeios, type LinksInput } from '@/lib/domain/textos';
import type { MeioDePagamento } from '@/lib/data/types';
import { Marcar } from './campos';
import { BotoesDoTexto, SituacaoDoTexto, useTexto, type SituacaoDoEditor } from './PublicarTexto';

export function LinksEditor({ inicial, situacao, conferencia }: {
  inicial: LinksInput;
  situacao: SituacaoDoEditor;
  /** Quem conferiu a lista em edição, e quando, por extenso. */
  conferencia?: string;
}) {
  const { valor: v, editar, erros, acao, antiga, operar, quadro } = useTexto('links', inicial, situacao);
  // Mudar a lista desfaz a conferência: quem marca de novo confere de novo.
  const marcar = (id: MeioDePagamento, sim: boolean) =>
    editar({ meios: MEIOS_DE_PAGAMENTO.map((m) => m.id).filter((m) => (m === id ? sim : v.meios.includes(m))), conferidaPara: null }, 'meios');

  return (
    <div ref={quadro}>
      <SituacaoDoTexto situacao={situacao} />
      <fieldset className={styles.fieldset}>
        <legend>Links de contato</legend>
        <p className="hint" style={{ margin: '0 0 14px' }}>Enquanto um campo está vazio, o link do rodapé leva ao Fale conosco da Ajuda.</p>
        <div className={styles.formGrid} data-duas="">
          <TextField id="instagram" type="url" inputMode="url" label="Instagram" value={v.instagram} error={erros.instagram} maxLength={200} onChange={(e) => editar({ instagram: e.target.value }, 'instagram')} hint="Endereço do perfil, como https://www.instagram.com/nomedaloja." />
          <TextField id="tiktok" type="url" inputMode="url" label="TikTok" value={v.tiktok} error={erros.tiktok} maxLength={200} onChange={(e) => editar({ tiktok: e.target.value }, 'tiktok')} hint="Endereço do perfil, como https://www.tiktok.com/@nomedaloja." />
          <TextField id="whatsapp" type="tel" inputMode="tel" label="WhatsApp" value={v.whatsapp} error={erros.whatsapp} maxLength={30} onChange={(e) => editar({ whatsapp: e.target.value }, 'whatsapp')} hint="Número com DDD, como (81) 99999-9999." />
          <TextField id="email" type="email" inputMode="email" label="E-mail de atendimento *" value={v.email} error={erros.email} maxLength={254} onChange={(e) => editar({ email: e.target.value }, 'email')} />
        </div>
      </fieldset>

      <fieldset id="meios-de-pagamento" tabIndex={-1} className={styles.fieldset} data-erro={erros.meios ? '' : undefined} aria-describedby={erros.meios ? 'meios-erro' : 'meios-dica'}>
        <legend>Meios de pagamento</legend>
        <p id="meios-dica" className="hint" style={{ margin: '0 0 8px' }}>Marque o que a conta do Mercado Pago aceita. A lista vale para o rodapé, a Ajuda e a etapa de pagamento.</p>
        <div className={styles.formGrid}>
          {MEIOS_DE_PAGAMENTO.map((m) => (
            <Marcar key={m.id} checked={v.meios.includes(m.id)} onChange={(e) => marcar(m.id, e.target.checked)}>{m.nome}</Marcar>
          ))}
        </div>
        {erros.meios ? <p id="meios-erro" className={cls.erro} role="alert">{erros.meios}</p> : null}
        <Marcar checked={v.conferidaPara !== null} onChange={(e) => editar({ conferidaPara: e.target.checked ? v.meios : null })}>Conferi esta lista com a conta do Mercado Pago</Marcar>
        {conferencia && v.conferidaPara && mesmosMeios(v.conferidaPara, inicial.meios) ? <p className="hint">Conferida por {conferencia}.</p> : null}
      </fieldset>

      <BotoesDoTexto
        nome="links e pagamento"
        situacao={situacao}
        previa="/admin/configuracoes/previa/links"
        atual="/admin/configuracoes/textos?grupo=links"
        antiga={antiga}
        pendente={acao.pendente}
        aviso={acao.aviso}
        operar={(o) => operar(o, v)}
      />
    </div>
  );
}
