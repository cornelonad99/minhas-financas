# CLAUDE.md — Minhas Finanças

Guia do projeto para o Claude Code. Descreve o que o app faz, como está organizado e o que não pode quebrar.

> O repositório é público e publicado no GitHub Pages: **nunca** coloque aqui (nem em commits) backups, saldos ou outros dados financeiros reais.

## Visão geral

- App de finanças pessoais, de um único usuário, pensado para iPhone (PWA instalado na tela de início).
- Nome no manifesto: "Minhas Finanças"; título da página: "Mis Finanzas".
- **Toda a interface é em espanhol** (`lang="es-PY"`). Textos novos na tela devem ser em espanhol. As categorias padrão são gravadas em português e traduzidas só na exibição.
- HTML, CSS e JavaScript puros: sem framework, dependências, build, backend ou login.
- Os dados ficam só no `localStorage` do navegador. Não há sincronização entre aparelhos; a proteção é exportar a cópia de segurança.
- Moedas: `PYG` (guarani, sem decimais), `BRL` e `USD`.
- Publicação: https://cornelonad99.github.io/minhas-financas/ (branch padrão `main`).

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html` | O app inteiro: HTML, CSS, JS e imagens em base64 (~400 KB, **minificado**) |
| `sw.js` | Service worker: busca HTML novo ao abrir e usa o cache quando offline |
| `manifest.webmanifest` | Manifesto do PWA |
| `icon-180/192/512.png` | Ícones |
| `COMO_CRIAR_ATALHO.txt` | Instruções do atalho de despesa do iOS (ver "Atalho do iOS") |

### Estrutura do `index.html`

1. `<head>`: CSS base (com a fonte Rubik embutida), `mf-visual-fixes-20261215`, `mf-menu-focus-fix-20261215`, `account-sheet-design`.
2. `<body>`: telas `<section class="tab">`, barra `<nav>`, menus animados e `<dialog>`s.
3. Script curto: substituto em memória se o `localStorage` estiver bloqueado.
4. Script principal: toda a lógica.
5. CSS do final: `mf-dark`, `mf-tech` (animações) e `pierre-skin` (tema atual). Vem por último e sobrescreve o anterior.
6. `mf-auto-category`: sugestão automática de categoria.

## Como trabalhar no código

- As linhas são enormes. Não leia o arquivo cru: remova os base64 e formate **uma cópia fora do repositório** (ex.: com `prettier`) para consultar.
- Edite o `index.html` com substituições pequenas e exatas. Não o reformate inteiro nem altere os base64.
- O commit `bf9c0e2` tem a última versão não minificada, com comentários. Serve de referência, mas **não restaure a partir dela**: há mudanças posteriores.
- Funções e variáveis são globais e chamadas por `onclick="..."` no HTML. Ao renomear, procure também nas strings de template.
- `$('id')` equivale a `document.getElementById`. Use `esc()` em todo texto do usuário inserido via `innerHTML`.

Para testar, sirva por HTTP (o service worker não funciona via `file://`):

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000` em largura de celular (~390 px), com dados fictícios. Verifique erros no console, as telas afetadas e os temas claro e escuro.

Comandos do projeto (em `.claude/skills/`): `/testar-app` (inclui um teste automático com dados fictícios), `/nova-funcao` e `/publicar`.

## Dados

Tudo fica no objeto global `db`, gravado em JSON na chave `minhas_financas_v1`.

| Campo | Conteúdo |
|---|---|
| `accounts` | `id, name, currency, initial, bank` |
| `transactions` | `id, type, accountId, amount, date, category, description, created` e opcionais |
| `categories` | `name, type (income/expense/transfer), icon, color` |
| `receivables` | "Pendientes": valores a receber, com `currency` e `realized` |
| `fixedExpenses` | `id, name, accountId, currency, amount, category, dueDate, repeat (monthly/once), cuotas, anchorDay` e opcionais `noDate, from, remind {days, time}, paidAt` |
| `monthlyBudgets` | `id, name, category, currency, limit, from (AAAA-MM)` |
| `monthlyClosings` | `{ "AAAA-MM": { start, end } }`, períodos personalizados |
| `accountOrder` | Ordem das contas (ids) |
| `homeSections` | Seções visíveis no Início |
| `weeklyBudgets` | Modelo semanal antigo; mantido só para compatibilidade dos dados e backups; não há código que o edite |

Opcionais em `transactions`:

- `realized: false` = pendente. Campo **ausente** significa realizado.
- `favorite`, `notes`, `attachment {name, base64}` (máximo 512 KB).
- Transferência: `toAccountId, receivedAmount, exchangeRate`.
- `budgetId`: gasto ligado a um orçamento mensal.
- `fixedExpenseId, fixedDueDate`: pagamento de um gasto fixo.

Datas são strings `AAAA-MM-DD`, comparadas como texto.

Outras chaves do `localStorage`:

- `minhas_financas_brl_pyg_v1`: cache da cotação.
- `mf_apariencia`: modo claro/escuro escolhido (`auto`, `light` ou `dark`). Não vai na cópia de segurança.
- `minhas_financas_v1_recovery`: cópia dos dados que não puderam ser lidos.
- `minhas_financas_v1_before_restore`: cópia anterior a uma restauração.
- `minhas_financas_v1_antes_limpieza`: cópia anterior à remoção de gastos fixos repetidos.

### Gravação

- `save()` grava `db`, chama `render()` e devolve `false` se faltar espaço; nesse caso, desfaz a mudança na memória. Só feche formulários e avise "Guardado" quando devolver `true`.
- `normalizeDb()` completa e corrige os dados ao abrir, restaurar ou sincronizar. `syncDb()` recebe o que outra aba gravou, para uma não apagar os dados da outra. Não guarde referências a objetos de `db` entre ações.
- Fluxos mais sensíveis montam um novo objeto, gravam e só então trocam `db` (ex.: `saveEntry`, `commitFixedData`). Prefira esse padrão: se faltar espaço, a memória não fica diferente do disco.
- `monthlyClosings` deve ser sempre **substituído**, nunca alterado no lugar: `closingPeriod()` usa cache pela referência do objeto.

## Regras de negócio

- **Saldo da conta** (`balance`): saldo inicial + receitas − gastos ± transferências, só realizados, até o fim do período selecionado.
- **Período do mês** (`closingPeriod`): mês civil, salvo datas definidas em "Cierre mensual". Um fechamento também ajusta os meses vizinhos. Use `inPeriod(data, mes)`; nunca compare só `AAAA-MM`.
- **Pendentes**: não entram no saldo.
  - Transação com `realized: false` entra no valor "Estimado".
  - `receivables` é uma lista separada que não afeta saldo nem estimado, mesmo quando marcada como recebida.
- **Estimado do Início**: realizado + transações pendentes, descontando o restante dos orçamentos mensais e os gastos fixos por pagar.
- **Transferências**: não são receita nem gasto. Entre moedas diferentes, o usuário informa o valor recebido ou a cotação.
- **Total em guaranis** (`TOTAL`): converte BRL e USD. Sem cotação, o total aparece como parcial.
- **Cotação**: `https://open.er-api.com/v6/latest/BRL`, única chamada externa do app. Mantenha o crédito exibido ao serviço.

### Orçamentos e gastos fixos

- **Mensal**: soma gastos realizados com o `budgetId`; não soma outros gastos só por terem a mesma categoria. Vale do mês `from` em diante.
- **Semanal** (`autoWeekly`): automático e em guaranis. Livre = receitas − gastos fixos − limites dos orçamentos mensais, distribuído pelas semanas. Só conta gastos variáveis (sem `fixedExpenseId` nem `budgetId` de um orçamento vigente; se o orçamento foi excluído, o gasto volta a contar aqui); o que sobra ou excede é redistribuído nas semanas seguintes.
- **Fixo**: só desconta do saldo ao confirmar o pagamento, que cria uma transação com a data de hoje.
  - Pode ser mensal ou único, com ou sem data, e dividido em 1 a 60 parcelas **dentro do mesmo vencimento**. A última parcela ajusta o arredondamento.
  - O id do pagamento é `fixed:<id>:<vencimento>[:<n>]`. O número da próxima parcela vem de `fixedMissing()`, não da contagem: pode haver lacunas.
  - Sem data e de uma só vez é um único vencimento, mesmo pago em meses diferentes (`fixedPaid`).
  - Mudar a data conserva as parcelas já pagas daquele vencimento. Não se pode escolher uma data já paga por completo.
  - Excluir o pagamento reabre o vencimento (`removeTransactionRestoringFixed`). Excluir o gasto fixo conserva os pagamentos.
  - O aviso no celular é um arquivo `.ics` compartilhado com o Calendário.

### Proteções

- Conta com transações não troca o saldo inicial; a moeda nunca muda depois de criada.
- Conta com transações, gastos fixos ou pendentes (`receivables`) não pode ser excluída.
- Categoria usada em transações, pendentes, gastos fixos ou orçamentos mensais não pode ser excluída. Renomeá-la atualiza todos eles; se criar outro campo que guarde o nome da categoria, inclua-o em `addCategory` e `deleteCategoryAt`.
- Restaurar uma cópia valida o arquivo, pede confirmação e baixa antes os dados atuais. O arquivo tem `app: "minhas-financas"`, `version: 1` e `data`.

### Valores digitados

Campos com `data-money` recebem pontos de milhar durante a digitação. Leia com `moneyNum('id')`, nunca com `Number(input.value)`. Exiba com `money()` ou `overviewAmount()`, e respeite `overviewAmountsHidden` (botão de ocultar valores) no resumo.

### Categoria automática

Ao digitar a descrição de um lançamento novo, sugere a categoria pelo histórico e depois por palavras-chave. Para quando o usuário escolhe manualmente e não age ao editar nem em gastos de orçamento. `lockAutoCategory()` a desliga no formulário aberto (usado pelo atalho).

### Conta automática

Ao digitar a descrição de um **gasto** novo, `accAuto()` (script `mf-auto-category`) escolhe a conta usada em gastos anteriores com descrição igual, com palavras em comum ou com o mesmo começo, nessa ordem. Usos recentes pesam mais.

- Sem histórico parecido, volta à conta inicial do formulário. O aviso aparece em `#autoAccHint`.
- Só troca a moeda se o valor ainda estiver vazio e o usuário não a tiver escolhido. Senão, procura contas da mesma moeda; se o costume for uma conta de outra moeda, apenas avisa.
- Para quando o usuário escolhe a conta. Não age ao editar, em receitas, pendentes ou transferências, nem se o formulário já abriu com uma conta definida. Em gastos de orçamento, mantém a moeda.
- `lockAutoAccount()` a desliga no formulário aberto.

### Atalho do iOS

`openShortcutExpense()` lê `?atalho=despesa&valor=&conta=&categoria=&descricao=` no `DOMContentLoaded` (depois do script `mf-auto-category`) e abre o formulário de gasto preenchido. **Nunca salva sozinho**: o usuário confirma.

- Os parâmetros não são confiáveis: use só `.value` e `textContent`, nunca `innerHTML`. Eles são removidos da URL com `history.replaceState`, preservando os demais.
- Conta (`shortcutAccount`): ignora acentos e maiúsculas; nome exato ou, se não houver, palavras inteiras do nome. Sem resultado único, nenhuma conta fica selecionada e salvar exige escolher uma. Se o atalho **não** enviar a conta, vale a conta automática pela descrição, só na moeda do formulário.
- Categoria (`shortcutCategory`): aceita o nome gravado ou o rótulo em espanhol. Se for válida, a categoria automática não a troca; se não, vale a padrão ou a sugerida pela descrição.
- Valor (`shortcutAmount`): aceita `50000`, `50.000`, `1.234,56`, `1,234.56`, `12.5`, `.5` e símbolos de moeda.
  - Com ponto e vírgula, o último é o decimal; um mesmo separador repetido é milhar.
  - Um único separador é decimal, exceto se tiver de 1 a 3 dígitos antes (sem começar com 0) e exatamente 3 depois: `12.345` e `12,345` são 12345; `0.500` é 0,5; `1234.567` é decimal.
  - Arredonda a 2 decimais, ou a inteiro em `PYG`. O que arredonda a 0 é inválido.
  - O valor original é reaplicado ao trocar a moeda, até o usuário editar o importe.
- Avisos em `#shortcutNotice`, dentro do formulário, atualizados conforme a moeda, a conta, a categoria e o importe:
  - conta ausente, desconhecida ou ambígua, ou encontrada só por parte do nome (mostra a escolhida);
  - valor ausente, inválido ou arredondado; em `BRL`/`USD`, também o separador único lido como milhar;
  - categoria desconhecida. Categoria ou descrição **ausentes** não geram aviso.
- Fora do formulário: sem contas, abre "Cuentas" com um `alert`; `atalho` diferente de `despesa` só mostra um `alert`; com dados corrompidos (`loadProblem`), remove os parâmetros e deixa só o aviso de recuperação.
- Com o formulário aberto, a atualização automática não recarrega a página.

## Telas

Navegação por `show(id)`; quase tudo é redesenhado por `render()`.

| `id` | Tela |
|---|---|
| `inicio` | Saldo, resumo, contas, últimos movimentos e gráfico |
| `movimentos` | Contas e transações, com filtros |
| `presupuesto` | Orçamento mensal, semanal e gastos fixos (`budgetView`) |
| `ajustes` | "Más opciones": menu, backup, limpeza de repetidos e versão |
| `graficos` | Rosca, linhas e barras por categoria ou conta |
| `resumenDetalle` | Detalhe de contas, receitas ou gastos |
| `contas` | Contas |
| `relatorios` / `cierre` | Relatórios mensais / fechamento e projeção de saldo |
| `configuraciones`, `categorySettings`, `editarInicio` | Configurações, categorias e seções do Início |

- O botão `+` abre transferência, receita, gasto (variável, fixo ou de orçamento) e pendentes. Em Orçamento, cria o item da visão atual.
- Contas são reordenadas com toque longo e arraste.
- Bancos com logotipo: Continental, BNF, Nubank, Coomecipar, GNB e Inter (`resolveBank` também reconhece pelo nome).

## Tema

- `applyTheme()` usa sempre o visual `pierre`. O usuário escolhe em "Más opciones" → "Apariencia": `auto` (padrão: escuro das 20h às 5h e claro no restante, pela hora do aparelho, não pela preferência do sistema), `light` ou `dark`.
- As regras base do `pierre` são escuras; o claro usa `html[data-skin="pierre"][data-theme="light"]`. Altere os dois.
- Respeite `prefers-reduced-motion` e as áreas seguras do iPhone (`env(safe-area-inset-*)`).

## Atualização e modo offline

- O `sw.js` busca o HTML novo a cada abertura, calcula um SHA-256 e o insere na meta `mf-content-version`. A página compara versões e recarrega sozinha, exceto com diálogo aberto ou campo em foco.
- O `sw.js` só aceita o HTML se ele tiver `<head>` e o texto `minhas_financas_v1`. **Não renomeie essa chave**: além de perder o acesso aos dados, a atualização pararia de funcionar.
- Mudanças no `index.html` não exigem trocar o nome do cache. Se trocar, mantenha o prefixo `minhas-financas-`, usado para achar cópias offline antigas.
- O texto de versão em "Más opciones" é manual.

## Cuidados ao alterar

- Não quebre a leitura de dados e backups existentes: campos novos devem ser opcionais e ter valor padrão, inclusive em `importData`.
- Teste saldo, período, moedas e pendentes ao mexer em cálculos.
- Não adicione envio de dados a serviços externos sem pedido explícito.
- Atualize este arquivo quando mudar dados, regras ou telas.

## Erros a não repetir (atendimento)

Anote aqui erros de processo ou de comunicação, com a regra que os evita.

- **Links:** quando o usuário precisar abrir uma página, envie o endereço completo (`https://...`) sozinho em uma linha, fora de bloco de código, para poder tocar e abrir. Bloco de código só se ele pedir para copiar. Não diga que o link "está na tela": diga onde tocar e o que fazer depois.
- **Passo a passo:** o usuário prefere instruções curtas. Dê só o próximo passo e resolva o que for possível sem ele.
- **Acesso ao GitHub:** confira cedo se o envio funciona (`git push --dry-run origin HEAD`). Se der erro 403, avise logo, envie o link de reconexão https://claude.ai/connect-github e não repita o envio até o usuário dizer que reconectou.
- **Trabalho só na sessão:** enquanto o envio não funcionar, deixe claro que os arquivos ainda não estão no GitHub e podem se perder.
