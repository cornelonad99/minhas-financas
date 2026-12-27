# CLAUDE.md — Minhas Finanças

Guia do projeto para o Claude Code. Descreve o que o app faz, como está organizado e o que não pode quebrar.

> O repositório é público e publicado no GitHub Pages: **nunca** coloque aqui (nem em commits) backups, saldos ou outros dados financeiros reais.

## Visão geral

- App de finanças pessoais, de um único usuário, pensado para iPhone (PWA instalado na tela de início).
- Nome no manifesto: "Minhas Finanças"; título da página: "Mis Finanzas".
- **Toda a interface é em espanhol** (`lang="es-PY"`). Textos novos na tela devem ser em espanhol. As categorias padrão são gravadas em português e traduzidas só na exibição.
- HTML, CSS e JavaScript puros: sem framework, dependências, build, testes automatizados, backend ou login.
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
| `COMO_CRIAR_ATALHO.txt` | Instruções do atalho do iOS (**desatualizado**, ver "Problemas conhecidos") |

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
| `weeklyBudgets` | Modelo semanal antigo; mantido nos dados, sem uso na tela atual |

Opcionais em `transactions`:

- `realized: false` = pendente. Campo **ausente** significa realizado.
- `favorite`, `notes`, `attachment {name, base64}` (máximo 512 KB).
- Transferência: `toAccountId, receivedAmount, exchangeRate`.
- `budgetId`: gasto ligado a um orçamento mensal.
- `fixedExpenseId, fixedDueDate`: pagamento de um gasto fixo.

Datas são strings `AAAA-MM-DD`, comparadas como texto.

Outras chaves do `localStorage`:

- `minhas_financas_brl_pyg_v1`: cache da cotação.
- `minhas_financas_v1_recovery`: cópia dos dados que não puderam ser lidos.
- `minhas_financas_v1_before_restore`: cópia anterior a uma restauração.
- `minhas_financas_v1_antes_limpieza`: cópia anterior à remoção de gastos fixos repetidos.

### Gravação

- `save()` grava `db` e chama `render()`.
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
- **Semanal** (`autoWeekly`): automático e em guaranis. Livre = receitas − gastos fixos − limites dos orçamentos mensais, distribuído pelas semanas. Só conta gastos variáveis (sem `fixedExpenseId` nem `budgetId`); o que sobra ou excede é redistribuído nas semanas seguintes.
- **Fixo**: só desconta do saldo ao confirmar o pagamento, que cria uma transação com a data de hoje.
  - Pode ser mensal ou único, com ou sem data, e dividido em 1 a 60 parcelas **dentro do mesmo vencimento**. A última parcela ajusta o arredondamento.
  - O id do pagamento é `fixed:<id>:<vencimento>[:<n>]`.
  - Excluir o pagamento reabre o vencimento (`removeTransactionRestoringFixed`). Excluir o gasto fixo conserva os pagamentos.
  - O aviso no celular é um arquivo `.ics` compartilhado com o Calendário.

### Proteções

- Conta com transações não troca o saldo inicial; a moeda nunca muda depois de criada.
- Conta com transações ou gastos fixos, e categoria em uso, não podem ser excluídas.
- Restaurar uma cópia valida o arquivo, pede confirmação e baixa antes os dados atuais. O arquivo tem `app: "minhas-financas"`, `version: 1` e `data`.

### Valores digitados

Campos com `data-money` recebem pontos de milhar durante a digitação. Leia com `moneyNum('id')`, nunca com `Number(input.value)`. Exiba com `money()` ou `overviewAmount()`, e respeite `overviewAmountsHidden` (botão de ocultar valores) no resumo.

### Categoria automática

Ao digitar a descrição de um lançamento novo, sugere a categoria pelo histórico e depois por palavras-chave. Para quando o usuário escolhe manualmente e não age ao editar nem em gastos de orçamento.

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

- `applyTheme()` usa sempre o visual `pierre`: escuro das 20h às 5h e claro no restante, pela hora do aparelho, não pela preferência do sistema.
- As regras base do `pierre` são escuras; o claro usa `html[data-skin="pierre"][data-theme="light"]`. Altere os dois.
- As telas `pHome`, `pActivity`, `pMore` e a barra `pNav` estão **desativadas** (`pOn()` retorna `false`). Editá-las não muda o app visível.
- Respeite `prefers-reduced-motion` e as áreas seguras do iPhone (`env(safe-area-inset-*)`).

## Atualização e modo offline

- O `sw.js` busca o HTML novo a cada abertura, calcula um SHA-256 e o insere na meta `mf-content-version`. A página compara versões e recarrega sozinha, exceto com diálogo aberto ou campo em foco.
- O `sw.js` só aceita o HTML se ele tiver `<head>` e o texto `minhas_financas_v1`. **Não renomeie essa chave**: além de perder o acesso aos dados, a atualização pararia de funcionar.
- Mudanças no `index.html` não exigem trocar o nome do cache. Se trocar, mantenha o prefixo `minhas-financas-`, usado para achar cópias offline antigas.
- O texto de versão em "Más opciones" é manual.

## Problemas conhecidos

Encontrados na leitura do código; ainda não corrigidos.

1. **Atalho do iOS não funciona**: o código que lia `?atalho=despesa&...` foi removido no commit `c7be009`. O app ignora a URL descrita em `COMO_CRIAR_ATALHO.txt`.
2. **Renomear categoria** não atualiza `monthlyBudgets`, que fica com o nome antigo. Excluir uma categoria também não verifica se um orçamento a usa.
3. **Excluir conta** não verifica `receivables`; o pendente passa a mostrar "Cuenta eliminada".
4. `detailMovementRow` usa uma variável `status` não definida ali: o texto acessível Realizado/Pendiente fica vazio.
5. O formulário de gasto fixo pede o ícone `account`, que não existe em `entryIconPaths`; o ícone de "Cuenta de pago" sai em branco.
6. O texto "Acerca de" diz que não há conversão automática de moedas, mas o total em guaranis a faz.
7. Há código sem uso: telas `p*`, formulários semanais antigos (`openWeeklyLimit`, `openWeeklyExpense`), `SKIN_KEY`, `fixedVisible` e `budgetMoney`.

## Cuidados ao alterar

- Não quebre a leitura de dados e backups existentes: campos novos devem ser opcionais e ter valor padrão, inclusive em `importData`.
- Teste saldo, período, moedas e pendentes ao mexer em cálculos.
- Não adicione envio de dados a serviços externos sem pedido explícito.
- Atualize este arquivo quando mudar dados, regras ou telas.
