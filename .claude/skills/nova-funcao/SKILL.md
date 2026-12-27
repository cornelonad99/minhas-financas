---
name: nova-funcao
description: Planeja, implementa, revisa e testa uma novidade ou mudança no app Minhas Finanças sem perder a compatibilidade com os dados já salvos. Use quando pedirem uma nova função, tela ou alteração no app.
argument-hint: "[o que você quer no app]"
---

# Nova função

Pedido: $ARGUMENTS

1. **Entender.** Leia o `CLAUDE.md` e o trecho de código envolvido. Se faltar uma decisão que só o usuário pode tomar, pergunte de uma vez, em português simples. No resto, escolha o caminho mais simples e diga qual foi.
2. **Planejar.** Diga em poucas linhas o que muda na tela, nos dados e nos cálculos.
3. **Proteger os dados.**
   - Não renomeie `minhas_financas_v1` nem campos existentes.
   - Campos novos são opcionais e têm valor padrão, inclusive ao restaurar cópias antigas.
   - Não grave nem apague nada sem uma ação do usuário.
   - Não envie dados a serviços externos sem pedido explícito.
4. **Implementar.** Siga "Como trabalhar no código" do `CLAUDE.md`: substituições pequenas no `index.html`, textos da tela em espanhol, `esc()` em textos do usuário, temas claro e escuro.
5. **Revisar.** Releia a diferença completa procurando valores errados, casos vazios e efeitos em outras telas. Use um agente revisor separado se o usuário pedir.
6. **Testar.** Siga a skill `testar-app` e teste a novidade pela interface. Se ela for permanente, acrescente um caso a `.claude/skills/testar-app/scripts/teste.js`.
7. **Documentar.** Atualize o `CLAUDE.md` se mudarem dados, regras ou telas.

Termine explicando o que mudou, como usar e o que não foi testado. Não publique: isso é feito com `/publicar`.
