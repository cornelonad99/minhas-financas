---
name: testar-app
description: Testa o app Minhas Finanças no navegador com dados fictícios, conferindo saldos, telas, atalho e temas. Use depois de qualquer mudança no index.html ou no sw.js, ou quando pedirem para testar o app.
---

# Testar o app

Argumento opcional: a função ou tela que mudou. $ARGUMENTS

1. Leia o `CLAUDE.md` para conhecer as regras de cálculo.
2. Na raiz do repositório, rode o teste básico:

   ```sh
   node .claude/skills/testar-app/scripts/teste.js /caminho/temporario/para/capturas
   ```

   Rode também os casos raros, em que dados ou vínculos podiam se perder:

   ```sh
   node .claude/skills/testar-app/scripts/casos-raros.js
   ```

   Eles usam Playwright com Chromium, sobem um servidor próprio e só usam dados fictícios. Se o Playwright não existir, avise; não adicione dependências ao repositório.
3. O teste básico não cobre tudo. Teste também, pela interface, o que mudou: caso normal, valores inválidos, cancelar, editar e excluir. Se a mudança tocar em cálculos, inclua PYG, BRL, USD, pendentes e fechamento mensal.
4. Olhe as capturas geradas (claro e escuro) e procure textos cortados ou sobrepostos.
5. Se algo falhar, veja se já falhava na versão anterior (`git show HEAD:index.html`).

Nunca use dados reais do usuário nem grave capturas ou backups no repositório.

Relate em português simples: o que passou, o que falhou e como reproduzir, e o que não foi testado. Um iPhone real e o app Atalhos nunca são cobertos aqui; diga isso quando for relevante.
