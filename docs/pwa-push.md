# PWA e avisos por push

O web do Pulo é instalável (manifest, service worker e página offline) e recebe avisos por Web Push (VAPID). Este documento diz como ligar, testar e o que cada peça faz. A API das rotas está em [api.md](api.md#avisos-por-push-apipush).

## O que existe

| Peça | Onde |
| --- | --- |
| Manifest, ícones do sapo, página offline | `apps/web/public/manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `offline.html` |
| Service worker (cache, push, clique) | `apps/web/public/sw.js`, registrado por `features/pwa/RegistrarPwa.tsx` (só em produção, HTTPS ou localhost) |
| Gerar os ícones de novo | `npx tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/gerar-icones-pwa.tsx` (usa o rosto do sapo e os tokens do tema) |
| Instalar o app | Perfil, seção "Aplicativo" (`features/pwa/InstalarApp.tsx`) |
| Ligar os avisos | Perfil, seção "Lembretes" (`features/pwa/Lembretes.tsx`, lógica em `avisos.ts`) |
| Rotas e envio | `apps/api/src/routes/push.ts`, `apps/api/src/push/*` |
| Tabelas | `push_subscription` e `push_preference` (migration `20261205120000_push`) |

## Regras do service worker

- **A API nunca passa pelo cache**: outra origem ou `/api/*` seguem direto para a rede.
- **O HTML nunca é guardado**: ele vem do Worker e, sem rede, a navegação mostra `/offline.html`.
- Só se guarda resposta 200 do mesmo site em `/assets/*` (arquivos do build, com hash no nome).
- Toda notificação recebida é mostrada (o Safari revoga a permissão de quem recebe push e não mostra nada). O toque abre só caminho do próprio site.
- Ao sair da conta o app cancela a inscrição do aparelho (servidor e navegador) e manda o worker limpar o cache.
- Para mudar o worker, aumente `VERSAO` em `sw.js` (o `activate` apaga os caches de versões antigas). O worker novo só assume quando as abas antigas fecham.

## Ligar os avisos no ambiente

Sem as três variáveis abaixo, `GET /api/push/config` e a inscrição respondem 503 `push_nao_configurado` e o app esconde a seção Lembretes. O resto da API não muda.

1. Gere o par de chaves **uma vez**, fora do repositório: `node apps/api/scripts/gerar-chaves-vapid.mjs` (só imprime no terminal).
2. Na pasta `apps/api`:
   - `npx wrangler secret put VAPID_PRIVATE_KEY` (a chave privada; é segredo)
   - em `wrangler.jsonc`, `vars`: `VAPID_PUBLIC_KEY` (a pública) e `VAPID_SUBJECT` (`mailto:` ou `https://` de contato do projeto)
3. Em desenvolvimento, as três ficam em `apps/api/.dev.vars` (ignorado pelo git).
4. **Trocar a chave invalida todas as inscrições**: os aparelhos reinscrevem sozinhos na próxima abertura do Perfil, mas só se estiverem com o app aberto. Guarde a privada num cofre.

A chave privada nunca vai ao app, ao log nem ao repositório. O log só guarda o nome do tipo de erro de envio, nunca o endereço da inscrição.

## Segurança do endereço da inscrição

O servidor envia a mensagem para o endereço que o navegador entregou. Por isso a API só aceita HTTPS, sem usuário nem porta, e só de serviço de push conhecido (`PUSH.allowedHostSuffixes` em `packages/core/config/push.ts`: Chrome e Edge, Firefox, Safari, Windows). Se um navegador novo usar outro serviço, a inscrição é recusada com 400 e a lista precisa de um novo sufixo.

## Como testar

- **Automático** (sem navegador): `npx turbo run test --filter=@pulo/api` roda um serviço de push falso que confere a assinatura VAPID e **decifra** a mensagem com as chaves do aparelho (`apps/api/src/push/enviar.test.ts`). Prova que o formato `aes128gcm` (RFC 8291) e o esquema `vapid` (RFC 8292), os que a Apple aceita, saem certos.
- **Manual**, em aparelho de verdade (não há navegador na VPS de desenvolvimento): veja o checklist no plano `pwa-plano.md` (pasta compartilhada do projeto) e, em resumo: instalar, ligar os avisos pelo botão, "Enviar um aviso de teste", fechar o app e receber.
  - Android Chrome: funciona em aba e instalado.
  - iPhone (iOS 16.4 ou superior): só com o Pulo adicionado à Tela de Início e aberto pelo ícone; a permissão só pode ser pedida num toque.
- O botão de teste respeita `PUSH.testIntervalSeconds` entre dois pedidos.

## O que ainda não existe

O **envio automático** dos lembretes (por exemplo, no horário de cada hábito) não faz parte desta entrega: ele depende de decisões do produto (textos, horários, quantos avisos por dia) e de um agendador (Cron Trigger do Worker). As preferências já gravam o canal de cada tipo e o horário de silêncio; `enviarParaPessoa` já faz o envio e a limpeza de inscrições mortas (404 e 410 expiram; falhas seguidas também).
