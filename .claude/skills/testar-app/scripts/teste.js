// Teste básico do app com dados fictícios. Uso: node teste.js [pasta-das-capturas]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '../../../..');
const OUT = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'mf-teste-'));
fs.mkdirSync(OUT, { recursive: true });
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let falhas = 0;
const ok = (nome, cond, extra = '') => { if (!cond) falhas++; console.log((cond ? 'OK    ' : 'FALHA ') + nome + (cond ? '' : '  ' + extra)); };
const igual = (nome, a, b) => ok(nome, JSON.stringify(a) === JSON.stringify(b), `obtido ${JSON.stringify(a)}, esperado ${JSON.stringify(b)}`);

const HOJE = '2026-06-15';
const DADOS = {
  accounts: [
    { id: 'a', name: 'Conta Teste', currency: 'PYG', initial: 1000000, bank: '' },
    { id: 'b', name: 'Reserva Teste', currency: 'BRL', initial: 100, bank: '' },
  ],
  categories: [
    { name: 'Salário', type: 'income' }, { name: 'Alimentação', type: 'expense' }, { name: 'Moradia', type: 'expense' },
  ],
  transactions: [
    { id: 't1', type: 'income', accountId: 'a', amount: 500000, date: HOJE, category: 'Salário', description: 'Sueldo', created: '1' },
    { id: 't2', type: 'expense', accountId: 'a', amount: 120000, date: HOJE, category: 'Alimentação', description: 'Cena', created: '2', budgetId: 'm' },
    { id: 't3', type: 'expense', accountId: 'a', amount: 70000, date: HOJE, category: 'Moradia', description: 'Pendiente', created: '3', realized: false },
    { id: 't4', type: 'transfer', accountId: 'a', toAccountId: 'b', amount: 130000, receivedAmount: 100, date: HOJE, category: 'Transferência', created: '4' },
  ],
  monthlyBudgets: [{ id: 'm', name: 'Comida', category: 'Alimentação', currency: 'PYG', limit: 300000, from: '2026-06' }],
  fixedExpenses: [{ id: 'f', name: 'Internet', accountId: 'a', currency: 'PYG', amount: 90000, category: 'Moradia', dueDate: '2026-06-20', repeat: 'monthly', cuotas: 1, anchorDay: 20 }],
  weeklyBudgets: [],
};

(async () => {
  const servidor = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TIPOS[path.extname(f)] || 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}/`;
  const navegador = await chromium.launch();
  const erros = [];

  async function abrir({ dados = DADOS, hora = '12:00:00', query = '' } = {}) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'es-PY', timezoneId: 'America/Asuncion', reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(e.message));
    await p.clock.setFixedTime(new Date(`${HOJE}T${hora}-03:00`));
    await p.route('https://open.er-api.com/**', (r) => {
      const agora = Date.parse(`${HOJE}T00:00:00Z`) / 1000;
      return r.fulfill({ json: { result: 'success', base_code: 'BRL', time_last_update_unix: agora, time_next_update_unix: agora + 172800, rates: { PYG: 1300, USD: 0.2 } } });
    });
    await p.addInitScript((d) => { if (d && !localStorage.getItem('minhas_financas_v1')) localStorage.setItem('minhas_financas_v1', JSON.stringify(d)); }, dados);
    await p.goto(base + query);
    await p.waitForFunction(() => typeof db === 'object' && document.documentElement.dataset.section === 'inicio');
    return p;
  }
  const gravado = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('minhas_financas_v1')));

  try {
    let p = await abrir();
    await p.waitForFunction(() => !!guaraniRate('USD'));
    igual('saldo PYG (sem o pendente)', await p.evaluate(() => balance(account('a'))), 1250000);
    igual('saldo BRL (transferência recebida)', await p.evaluate(() => balance(account('b'))), 200);
    igual('orçamento mensal: restante', await p.evaluate(() => mbRemaining(db.monthlyBudgets[0], '2026-06')), 180000);
    igual('semanal: livre do período', await p.evaluate(() => autoWeekly('2026-06').free), 110000);
    igual('total em guaranis', await p.evaluate(() => consolidatedTotals('2026-06', monthlyTotals('2026-06', 'PYG')).balance), 1510000);

    for (const tela of ['inicio', 'movimentos', 'presupuesto', 'graficos', 'contas', 'relatorios', 'cierre', 'ajustes', 'configuraciones', 'categorySettings', 'editarInicio']) {
      await p.evaluate((t) => show(t), tela);
      ok('tela ' + tela, await p.locator('#' + tela).isVisible());
    }

    await p.evaluate(() => openTransaction(undefined, 'expense'));
    await p.locator('#fAmount').pressSequentially('25000');
    igual('milhar ao digitar', await p.inputValue('#fAmount'), '25.000');
    await p.fill('#fDescription', 'Gasto de prueba');
    await p.click('#form button[type=submit]');
    let d = await gravado(p);
    igual('gasto gravado', d.transactions.filter((t) => t.description === 'Gasto de prueba').map((t) => [t.amount, t.accountId, t.type]), [[25000, 'a', 'expense']]);
    igual('saldo depois do gasto', await p.evaluate(() => balance(account('a'))), 1225000);

    p.on('dialog', (x) => x.accept());
    await p.evaluate(() => payFixedExpense('f', '2026-06-20'));
    igual('gasto fixo pago desconta do saldo', await p.evaluate(() => balance(account('a'))), 1135000);
    igual('gasto fixo avança o mês', await p.evaluate(() => db.fixedExpenses[0].dueDate), '2026-07-20');
    await p.evaluate(() => { removeTransactionRestoringFixed('fixed:f:2026-06-20'); save(); });
    igual('excluir pagamento reabre o vencimento', await p.evaluate(() => [db.fixedExpenses[0].dueDate, balance(account('a'))]), ['2026-06-20', 1225000]);

    d = await gravado(p);
    await p.reload();
    igual('dados iguais depois de recarregar', await gravado(p), d);
    const [baixado] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => exportData())]);
    const copia = path.join(OUT, 'copia-ficticia.json');
    await baixado.saveAs(copia);
    await p.evaluate(() => { db.transactions = []; save(); });
    await p.setInputFiles('#importFile', copia);
    await p.waitForFunction(() => db.transactions.length > 0);
    igual('exportar e restaurar cópia', await gravado(p), d);
    await p.context().close();

    p = await abrir({ query: '?atalho=despesa&valor=50000&conta=conta%20teste&categoria=vivienda&descricao=Atajo' });
    await p.waitForSelector('#modal[open]');
    igual('atalho preenche', await p.evaluate(() => [moneyNum('fAmount'), $('fAccount').value, $('fCategory').value, $('fDescription').value]), [50000, 'a', 'Moradia', 'Atajo']);
    igual('atalho não grava sozinho', (await p.evaluate(() => db.transactions.length)), 4);
    ok('atalho limpa o endereço', !p.url().includes('atalho'), p.url());
    await p.screenshot({ path: path.join(OUT, 'atalho.png') });
    await p.click('#form button[type=submit]');
    igual('atalho grava ao confirmar', (await gravado(p)).transactions.length, 5);
    await p.context().close();

    p = await abrir({ query: '?atalho=despesa&valor=50000&conta=conta%20teste&categoria=Inexistente' });
    await p.waitForSelector('#modal[open]');
    ok('atalho avisa categoria desconhecida', await p.locator('#shortcutNotice').isVisible());
    await p.selectOption('#fCategory', 'Moradia');
    ok('aviso some ao escolher a categoria', await p.locator('#shortcutNotice').isHidden());
    await p.context().close();

    // Conta automática
    const g = (id, accountId, description, date) => ({ id, type: 'expense', accountId, amount: 1, date, category: 'Alimentação', description, created: id });
    const comHistorico = {
      ...DADOS, monthlyBudgets: [], fixedExpenses: [],
      accounts: [...DADOS.accounts, { id: 'c', name: 'Otra Teste', currency: 'PYG', initial: 0, bank: '' }],
      transactions: [
        g('h1', 'c', 'Nafta Shell', '2026-06-01'), g('h2', 'b', 'Suscripción', '2026-06-02'),
        g('h3', 'a', 'Farmacia', '2026-05-01'), g('h4', 'a', 'Farmacia', '2026-05-02'),
        g('h5', 'c', 'Farmacia', '2026-06-03'), g('h6', 'c', 'Farmacia', '2026-06-04'),
      ],
    };
    p = await abrir({ dados: comHistorico });
    const conta = () => p.evaluate(() => [$('fAccount').value, $('fCurrency').value]);
    const dica = () => p.evaluate(() => { const e = $('autoAccHint'); return e && !e.hidden ? e.textContent : ''; });
    const novo = (tipo = 'expense', c) => p.evaluate(([t, x]) => { $('modal').close(); openTransaction(undefined, t, x || undefined); }, [tipo, c]);
    await novo();
    await p.fill('#fAmount', '50000');
    await p.fill('#fDescription', 'nafta');
    igual('conta automática pelo histórico', await conta(), ['c', 'PYG']);
    ok('conta automática avisa', (await dica()).startsWith('Cuenta elegida automáticamente'));
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, 'conta-automatica.png') });
    await p.fill('#fDescription', 'zzz');
    igual('sem histórico volta à conta inicial', [await conta(), await dica()], [['a', 'PYG'], '']);
    await p.fill('#fDescription', 'suscripcion');
    igual('valor já digitado não muda a moeda', [await conta(), await p.evaluate(() => moneyNum('fAmount'))], [['a', 'PYG'], 50000]);
    ok('avisa conta habitual em outra moeda', (await dica()).includes('Reserva Teste (BRL)'), await dica());
    await p.selectOption('#fCurrency', 'BRL');
    igual('trocar a moeda na mão usa a conta habitual', await conta(), ['b', 'BRL']);
    await novo();
    await p.fill('#fDescription', 'suscripcion');
    igual('valor vazio pode mudar a moeda', await conta(), ['b', 'BRL']);
    await p.fill('#fDescription', 'farmacia');
    igual('usos recentes pesam mais', await conta(), ['c', 'PYG']);
    await p.selectOption('#fAccount', 'a');
    await p.fill('#fDescription', 'nafta shell');
    igual('escolha manual da conta é mantida', [await conta(), await dica()], [['a', 'PYG'], '']);
    await novo();
    await p.fill('#fAmount', '1000');
    await p.fill('#fDescription', 'nafta');
    await p.click('#form button[type=submit]');
    igual('grava na conta automática', (await gravado(p)).transactions.slice(-1).map((t) => [t.accountId, t.amount]), [['c', 1000]]);
    await novo('income');
    await p.fill('#fDescription', 'nafta');
    igual('receita não usa conta automática', (await conta())[0], 'a');
    await novo('expense', 'a');
    await p.fill('#fDescription', 'nafta');
    igual('conta definida ao abrir é mantida', (await conta())[0], 'a');
    await p.evaluate(() => { $('modal').close(); openTransaction('h3'); });
    await p.fill('#fDescription', 'nafta');
    igual('editar não troca a conta', (await conta())[0], 'a');
    await p.evaluate(() => $('modal').close());
    await p.evaluate(() => { db.monthlyBudgets = [{ id: 'o', name: 'Lazer', category: 'Moradia', currency: 'PYG', limit: 9, from: '2026-06' }]; openBudgetExpense('o'); });
    await p.fill('#fDescription', 'suscripcion');
    igual('gasto de orçamento mantém a moeda', (await conta())[1], 'PYG');
    await p.fill('#fDescription', 'nafta');
    igual('gasto de orçamento usa a conta habitual', [await conta(), await p.inputValue('#fCategory')], [['c', 'PYG'], 'Moradia']);
    await p.fill('#fAmount', '5');
    await p.click('#form button[type=submit]');
    igual('gasto de orçamento fica vinculado', (await gravado(p)).transactions.slice(-1)[0].budgetId, 'o');
    await p.evaluate(() => { openBudgetExpense('o'); $('modal').close(); openTransaction(undefined, 'expense'); });
    await p.fill('#fAmount', '6');
    await p.click('#form button[type=submit]');
    igual('gasto normal não herda o orçamento', (await gravado(p)).transactions.slice(-1)[0].budgetId ?? null, null);
    await p.context().close();

    p = await abrir({ dados: comHistorico, query: '?atalho=despesa&valor=50000&categoria=vivienda&descricao=nafta' });
    await p.waitForSelector('#modal[open]');
    igual('atalho sem conta usa o histórico', [await conta(), await p.inputValue('#fCategory')], [['c', 'PYG'], 'Moradia']);
    ok('atalho sem conta: aviso some', !(await p.locator('#shortcutNotice').isVisible()));
    await p.context().close();
    p = await abrir({ dados: comHistorico, query: '?atalho=despesa&valor=50000&conta=Inexistente&descricao=nafta' });
    await p.waitForSelector('#modal[open]');
    igual('atalho com conta desconhecida não adivinha', (await conta())[0], '');
    await p.context().close();

    p = await abrir({ dados: null });
    igual('primeiro uso sem contas', await p.evaluate(() => db.accounts.length), 0);
    await p.context().close();

    for (const [tema, hora] of [['light', '12:00:00'], ['dark', '22:00:00']]) {
      p = await abrir({ hora });
      igual('tema ' + tema, await p.evaluate(() => document.documentElement.dataset.theme), tema);
      for (const tela of ['inicio', 'movimentos', 'presupuesto']) {
        await p.evaluate((t) => show(t), tela);
        await p.waitForTimeout(400);
        await p.screenshot({ path: path.join(OUT, `${tela}-${tema}.png`) });
      }
      await p.context().close();
    }
  } catch (e) {
    ok('execução do teste', false, e.stack);
  } finally {
    igual('sem erros de JavaScript', erros, []);
    await navegador.close();
    servidor.close();
  }
  console.log(`\n${falhas ? falhas + ' falha(s)' : 'Tudo certo'}. Capturas em ${OUT}`);
  process.exitCode = falhas ? 1 : 0;
})();
