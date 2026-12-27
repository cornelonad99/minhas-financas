---
name: publicar
description: Confere, atualiza a versão e envia o app Minhas Finanças ao GitHub.
disable-model-invocation: true
argument-hint: "[resumo da mudança]"
---

# Publicar

Resumo: $ARGUMENTS

O site no GitHub Pages é público e o app instalado se atualiza sozinho a partir dele. Trate cada publicação como definitiva.

1. **Conferir.** Veja `git status` e a diferença completa. Pare se houver backup, captura, senha ou dado financeiro real, ou mudança que você não reconhece.
2. **Testar.** Siga a skill `testar-app`. Se algo falhar, pare e explique.
3. **Versão.** Se o app mudou, atualize a data e a descrição curta em "Más opciones" (`Versión DD/MM/AAAA · ...`) no `index.html`. Confirme que `minhas_financas_v1` e `<head>` continuam nele: o `sw.js` depende disso.
4. **Enviar.** Faça o commit só dos arquivos da mudança e envie para a branch de trabalho da sessão. Não use force push.
5. **Colocar no ar.** O app só muda quando a alteração chega à branch publicada (normalmente `main`). Antes disso, lembre o usuário de exportar uma cópia no app (Más → Exportar copia) e peça confirmação explícita. Sem ela, pare na branch de trabalho.
6. **Conferir o resultado.** Depois de publicar, veja se o commit está na branch publicada e diga ao usuário para abrir o app com internet e verificar a versão em "Más opciones".

Se o GitHub recusar o envio por falta de acesso, diga isso com clareza e indique https://claude.ai/connect-github. Não tente outro caminho.
