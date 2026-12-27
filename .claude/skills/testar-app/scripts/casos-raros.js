// Casos raros em que dados ou vínculos podiam se perder. Uso: node casos-raros.js [pasta-do-app]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../../../..'));
const HOJE = '2026-06-15';
let falhas = 0;
const igual = (nome, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) falhas++; console.log(ok ? 'OK    ' + nome : `FALHA ${nome}  obtido ${JSON.stringify(a)}, esperado ${JSON.stringify(b)}`); };
const conta = (id, currency = 'PYG', initial = 1000000) => ({ id, name: 'Conta ' + id, currency, initial, bank: '' });
const gasto = (id, extra = {}) => ({ id, type: 'expense', accountId: 'a', amount: 1000, date: HOJE, category: 'Casa', description: id, created: id, ...extra });
const fixo = (extra = {}) => ({ id: 'f', name: 'Luz', accountId: 'a', currency: 'PYG', amount: 90000, category: 'Casa', dueDate: '2026-06-20', repeat: 'monthly', cuotas: 3, anchorDay: 20, ...extra });
const dados = (extra = {}) => ({ accounts: [conta('a'), conta('b', 'BRL', 100)], transactions: [], categories: [{ name: 'Casa', type: 'expense' }, { name: 'Salário', type: 'income' }], monthlyBudgets: [], fixedExpenses: [], weeklyBudgets: [], ...extra });

const CASOS = {
  'orçamento excluído: gastos voltam a contar na semana': async (abrir) => {
    const p = await abrir(dados({ transactions: [gasto('g', { budgetId: 'sumiu', amount: 7000 })] }));
    return [await p.evaluate(() => autoWeekly('2026-06').cur.spent), 7000];
  },
  'pagar de novo uma parcela excluída não repete o id': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo()] }));
    return [await p.evaluate(() => {
      const d = '2026-06-20', ids = () => db.transactions.map((t) => t.id);
      payFixedExpense('f', d); payFixedExpense('f', d);
      removeTransactionRestoringFixed(ids()[0]); save();
      payFixedExpense('f', d);
      return [db.transactions.length, new Set(ids()).size];
    }), [2, 2]];
  },
  'parcelas somam o total mesmo pagando fora de ordem': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo({ amount: 100000 })] }));
    return [await p.evaluate(() => {
      const d = '2026-06-20';
      for (let i = 0; i < 3; i++) payFixedExpense('f', d);
      removeTransactionRestoringFixed(db.transactions[0].id); save();
      const resta = fixedRemaining(db.fixedExpenses[0], d);
      payFixedExpense('f', d);
      return [resta, db.transactions.reduce((s, t) => s + t.amount, 0)];
    }), [33333, 100000]];
  },
  'mudar a data do gasto fixo conserva parcelas pagas': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo()] }));
    await p.evaluate(() => { payFixedExpense('f', '2026-06-20'); openFixedExpense('f'); });
    await p.fill('#fixedDate', '2026-06-25');
    await p.click('#fixedExpenseForm button[type=submit]');
    return [await p.evaluate(() => fixedPendingItems('2026-06').map((x) => [x.date, x.amount])), [['2026-06-25', 60000]]];
  },
  'gasto fixo não pode ficar num vencimento já pago': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo({ cuotas: 1 })] }));
    await p.evaluate(() => { payFixedExpense('f', '2026-06-20'); openFixedExpense('f'); });
    await p.fill('#fixedDate', '2026-06-20');
    await p.click('#fixedExpenseForm button[type=submit]');
    return [await p.evaluate(() => db.fixedExpenses[0].dueDate), '2026-07-20'];
  },
  'fixo sem data e único: parcelas pagas valem no mês seguinte': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo({ noDate: true, from: '2026-05', dueDate: '', repeat: 'once' })], transactions: [gasto('fixed:f:2026-05-01', { fixedExpenseId: 'f', fixedDueDate: '2026-05-01', amount: 30000, date: '2026-05-10' })] }));
    return [await p.evaluate(() => fixedPendingItems('2026-06').map((x) => x.amount)), [60000]];
  },
  'total de gastos inclui outras moedas': async (abrir) => {
    const p = await abrir(dados({ transactions: [gasto('x', { amount: 10000 }), gasto('y', { accountId: 'b', amount: 10 })] }));
    await p.waitForFunction(() => !!guaraniRate('BRL'));
    await p.evaluate(() => changeTransactionView('expense', true));
    return [(await p.locator('#transactionSummary strong').nth(1).innerText()).replace(/\D/g, ''), '23000'];
  },
  'filtro por moeda mostra só a moeda escolhida': async (abrir) => {
    const p = await abrir(dados({ transactions: [gasto('x', { amount: 10000 }), gasto('y', { accountId: 'b', amount: 10 })] }));
    await p.evaluate(() => { changeTransactionView('expense', true); $('filterCurrency').value = 'BRL'; render(); });
    return [(await p.locator('#transactionSummary strong').nth(1).innerText()).replace(/[^\d,]/g, ''), '10,00'];
  },
  'duas abas: uma não apaga o gasto da outra': async (abrir) => {
    const p = await abrir(dados()), q = await p.context().newPage();
    await q.goto(p.url());
    await q.evaluate(() => { db.transactions.push({ id: 'n', type: 'expense', accountId: 'a', amount: 5, date: '2026-06-15', category: 'Casa', created: '1' }); save(); });
    await p.waitForTimeout(200);
    await p.evaluate(() => save());
    return [await p.evaluate(() => JSON.parse(localStorage.getItem(KEY)).transactions.length), 1];
  },
  'atualizar a cotação não apaga datas digitadas no fechamento': async (abrir) => {
    const p = await abrir(dados());
    await p.evaluate(() => show('cierre'));
    await p.fill('#closingStart', '2026-06-05');
    await p.evaluate(() => render());
    const digitado = await p.inputValue('#closingStart');
    await p.evaluate(() => { show('inicio'); show('cierre'); });
    return [[digitado, await p.inputValue('#closingStart')], ['2026-06-05', '2026-06-01']];
  },
  'fechamento salvo continua na tela': async (abrir) => {
    const p = await abrir(dados());
    await p.evaluate(() => show('cierre'));
    await p.fill('#closingStart', '2026-06-05');
    await p.click('#closingForm button[type=submit]');
    await p.evaluate(() => shiftMonth(-1));
    return [[await p.inputValue('#closingStart'), await p.inputValue('#closingEnd')], ['2026-05-01', '2026-06-04']];
  },
  'sem espaço: não diz que salvou nem fecha o formulário': async (abrir) => {
    const p = await abrir(dados());
    await p.evaluate(() => { openAccount(); $('fName').value = 'Nova'; Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    await p.click('#form button[type=submit]');
    return [await p.evaluate(() => [db.accounts.length, $('modal').open, $('toast').textContent]), [2, true, '']];
  },
  'conta com saldo inicial negativo não zera ao editar': async (abrir) => {
    const p = await abrir(dados({ accounts: [conta('a', 'PYG', -500000)] }));
    await p.evaluate(() => openAccount('a'));
    await p.fill('#fName', 'Outro nome');
    await p.locator('#fInitial').press('End');
    await p.locator('#fInitial').press('0');
    await p.click('#form button[type=submit]');
    return [await p.evaluate(() => db.accounts[0].initial), -5000000];
  },
  'ids repetidos antigos são separados ao abrir': async (abrir) => {
    const p = await abrir(dados({ transactions: [gasto('x'), gasto('x', { amount: 5 })] }));
    return [await p.evaluate(() => [new Set(db.transactions.map((t) => t.id)).size, db.transactions.reduce((s, t) => s + t.amount, 0)]), [2, 1005]];
  },
  'menu reaberto rápido não some': async (abrir) => {
    const p = await abrir(dados());
    await p.evaluate(() => { openMenu('txMenu'); closeMenu('txMenu'); setTimeout(() => openMenu('txMenu'), 50); });
    await p.waitForTimeout(500);
    return [await p.evaluate(() => $('txMenu').classList.contains('open')), true];
  },
  'renomear categoria atualiza o filtro de gastos fixos': async (abrir) => {
    const p = await abrir(dados({ fixedExpenses: [fixo()] }));
    await p.evaluate(() => { fixedCat = 'Casa'; editCategory(0); $('newCategory').value = 'Lar'; addCategory(); });
    return [await p.evaluate(() => fixedCat), 'Lar'];
  },
  'aviso mensal do dia 31 não pula meses curtos': async (abrir) => {
    const p = await abrir(dados());
    return [await p.evaluate(() => fixedIcsText({ id: 'x', name: 'x', accountId: 'a', amount: 1, dueDate: '2026-07-31', repeat: 'monthly', remind: { days: 0, time: '09:00' } }).match(/RRULE.*/)[0]), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'];
  },
  'cópia com valores em texto não estraga as somas': async (abrir) => {
    const p = await abrir(dados());
    await p.setInputFiles('#importFile', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'minhas-financas', version: 1, data: dados({ transactions: [gasto('x', { amount: '10' }), gasto('y', { amount: '20' })] }) })) });
    await p.waitForFunction(() => db.transactions.length === 2);
    return [await p.evaluate(() => monthlyTotals('2026-06', 'PYG').expense), 30];
  },
  'excluir pendente mantém o mês aberto': async (abrir) => {
    const p = await abrir(dados({ receivables: [{ id: 'r', type: 'pending', accountId: 'a', currency: 'PYG', amount: 1, date: '2026-04-10', category: 'Casa', realized: false }] }));
    await p.evaluate(() => { pendingMonth = '2026-04'; openTransaction('r', 'pending'); deleteCurrent(); });
    return [await p.evaluate(() => pendingMonth), '2026-04'];
  },
};

(async () => {
  const servidor = http.createServer((q, r) => {
    const f = path.join(ROOT, 'index.html');
    if (!/^\/(index\.html)?(\?|$)/.test(q.url)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(f));
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${servidor.address().port}/`;
  const navegador = await chromium.launch();
  const abrirEm = (contextos, erros) => async (d) => {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'es-PY', timezoneId: 'America/Asuncion' });
    contextos.push(ctx);
    ctx.setDefaultTimeout(5000);
    await ctx.route('https://open.er-api.com/**', (r) => { const t = Date.parse(HOJE + 'T00:00:00Z') / 1000; return r.fulfill({ json: { result: 'success', base_code: 'BRL', time_last_update_unix: t, time_next_update_unix: t + 172800, rates: { PYG: 1300, USD: 0.2 } } }); });
    await ctx.addInitScript((x) => { if (!localStorage.getItem('minhas_financas_v1')) localStorage.setItem('minhas_financas_v1', JSON.stringify(x)); }, d);
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date(HOJE + 'T12:00:00-03:00'));
    p.on('pageerror', (e) => erros.push(e.message));
    p.on('dialog', (x) => x.accept());
    await p.goto(url);
    await p.waitForFunction(() => document.documentElement.dataset.section === 'inicio');
    return p;
  };
  await Promise.all(Object.entries(CASOS).map(async ([nome, f]) => {
    const contextos = [], erros = [];
    try { const [a, b] = await f(abrirEm(contextos, erros)); igual(nome, a, b); if (erros.length) igual(nome + ' (sem erros)', erros, []); } catch (e) { igual(nome, String(e.message).slice(0, 160), 'sem exceção'); }
    await Promise.all(contextos.map((c) => c.close()));
  }));
  await navegador.close(); servidor.close();
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
  process.exitCode = falhas ? 1 : 0;
})();
