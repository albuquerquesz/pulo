# Entrega: checklist e publicação web (spec 10)

Prazo: 30/11/2026 às 23h59 (horário de Brasília). Congelamento de commits de 30/11 23h59 até a final (12/12).
Painel de envio: https://hackbrasil.com/painel (login por código de 6 dígitos no e-mail). Vale a última versão enviada no prazo.

## Publicação web
- O web (`apps/web`, TanStack Start) e a API sobem no Cloudflare Workers pelo CI a cada push na `main`.
- Conferir em https://pulo-web.albqvictor.workers.dev a rota inicial, uma rota profunda e a entrada com a conta Google.
- O app deve ficar no ar durante toda a avaliação e depois do congelamento.

## Regras do regulamento (conferidas em 30/11)
- Critérios, de 0 a 10 cada, com peso igual: execução técnica, implementação técnica, impacto e qualidade da comunicação (vídeo). Mínimo de 20 de 40 para a final.
- Enquadramento na trilha é condição, não nota: o projeto precisa se encaixar de verdade em Saúde e bem estar.
- Repositório público, criado depois de 4/11 às 21h, sem fork e sem histórico importado, público até 15/12.
- Licença não é obrigatória, mas não pode impedir ler, executar e testar.
- Vídeo de até 3 minutos, acessível sem login, em português ou inglês, mostrando o produto funcionando.
- Demo sem dados pessoais reais de terceiros.

## Checklist do painel
- [ ] Nome, frase de apresentação, descrição, trilha Saúde e bem estar
- [ ] Link do repositório: https://github.com/albuquerquesz/pulo
- [ ] Link do app no ar: https://pulo-web.albqvictor.workers.dev (a entrada é só pela conta Google; dizer isso na descrição)
- [ ] Link do vídeo (até 3 min, sem login, em português)
- [ ] Aceite do regulamento em nome do time

## Checagens
- [x] Repositório público, sem fork, com licença MIT (conferido com `gh repo view`)
- [x] Primeiro commit em 21/11/2026 21:33, posterior a 4/11 às 21h (`git log --reverse`)
- [x] Busca por chave ou segredo no repositório: só fixtures de teste e referências do CI
- [x] CI da `main` verde em 30/11 (lint, typecheck, testes, build e deploy)
- [x] App e API respondem (`GET /` e `GET /health`)
- [ ] Entrar com a conta Google no app publicado, do zero, antes de gravar o vídeo
- [ ] README com o problema, o público e o enquadramento em Saúde e bem estar
- [ ] Nenhum dado pessoal real no vídeo nem no repositório (gravar com uma conta de teste)
- [ ] Repositório público até 15/12
- [ ] Finalistas em 2/12, confirmar presença até 4/12 às 23h59, final presencial em São Paulo em 12/12

## Roteiro do vídeo (até 3 min)

Gravar já logado, em uma conta de teste, com hábitos, tarefa e meta criados antes. Narrar em português, só o que o app faz de verdade.
Não falar em IA: a proposta da semana, quando aparece, é uma "Sugestão" por regras.

| Tempo | Cena | O que mostrar e dizer |
| --- | --- | --- |
| 0:00 | Problema | A pessoa desiste do app de hábitos no primeiro dia ruim: a sequência zera e vem a culpa. Isso pesa no bem estar. |
| 0:15 | Hoje e lagoa | A lagoa dos pulos do dia e o sapo na última folha. Cada hábito ou tarefa feito é mais uma folha. |
| 0:35 | Um dia | Marcar um hábito e uma tarefa, o sapo avança e rende joias. |
| 1:00 | Foco na Casa | Escolher 25 minutos, o sapo passeia pelo quarto e as joias aparecem com o tempo. |
| 1:35 | Loja e Ilha | Ver a prévia de um móvel no quarto, comprar com as joias e mostrar uma parte nova da casa na Ilha. |
| 2:00 | Sem culpa | Tocar em Descansar hoje: o descanso conta, a sequência continua, e o gelo guarda um dia vazio. |
| 2:20 | Metas e tarefas | Uma meta com marcos e o baú; o quadro de tarefas com as quatro colunas. |
| 2:35 | Claude pelo MCP (opcional) | Em Perfil, Conectar com o Claude, e pedir para marcar um hábito. Só entra se já estiver conectado e testado. |
| 2:45 | Fechamento | Para quem é, trilha Saúde e bem estar, não é app clínico, link do app e do repositório (MIT). |

Se passar de 3 minutos, corte de baixo para cima: MCP, depois metas e tarefas, depois a Ilha.
