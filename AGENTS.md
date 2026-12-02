<!-- CRIEFY:CONTEXTO -->
# Instruções compartilhadas do projeto (CrieFy)

Antes de planejar ou alterar arquivos, leia `CLAUDE.md` integralmente. Ele contém as regras obrigatórias do produto, do template, da paleta e do fluxo de construção. O pedido textual do usuário define o produto; o template define somente o visual.

<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

<!-- CRIEFY:MEMORIA:INICIO -->
# Memória do projeto (mantida pelo CrieFy)

Este arquivo é escrito automaticamente. Ele existe para que o trabalho
continue consistente quando o motor de IA opera (Claude Code ↔ GPT Codex ↔ Antigravity).
**Leia antes de agir e não recomece o que já está feito.**

## O que já foi feito (Histórico de Turnos)

- Turno conversacional: "Olá vamos voltar com o projeto?" _(criefy)_ — 2026-12-02
- Turno conversacional: "Então ele não está aparecendo pra mim, você consegue ver o que está acontecendo ?" _(criefy)_ — 2026-12-02
- Turno conversacional: "Vamos lá eu lembrei o que ocorreu, preciso inovar o projeto então conto contigo para fazer algumas alterações" _(criefy)_ — 2026-12-02
- Turno conversacional: "Eu quero que dentro desse site que criamos a pessoa consiga criar site para o negócio dela mesma O sistema de leads pode" _(criefy)_ — 2026-12-02
- Turno conversacional: "Então pra ficar mais fácil a pessoa mesmo cria o gasto Coloca o nome e valor e especifica o que é O mesmo para ganhos" _(criefy)_ — 2026-12-02
- Turno conversacional: "Isso tem que estar alinhado com o menu de seções" _(criefy)_ — 2026-12-02
- Turno conversacional: "Você pode manter os que tem ali já Como isso será um microsaas preciso que também coloque os planos e valores Vyntra Sta" _(criefy)_ — 2026-12-02
- Turno conversacional: "Agora você precisa me dar ideia das limitações tipo o que o Start vai ter O que o team vai ter e o que o premium vai ter" _(criefy)_ — 2026-12-02
- Turno conversacional: "Mas das imagens vamos implementar algo que seja pago a parte o que acha?" _(criefy)_ — 2026-12-02
- Turno conversacional: "O problema que eu preciso saber como vou colocar isso do criativo ainda" _(criefy)_ — 2026-12-02
- Turno conversacional: "Podemos usar o gpt?" _(criefy)_ — 2026-12-02
- Turno conversacional: "Então vamos limitar as gerações pelo site gpt gratis" _(criefy)_ — 2026-12-02
- Turno conversacional: "Tem outras opções melhores?" _(criefy)_ — 2026-12-02
- Turno conversacional: "O problema que não tenho dinheiro agora pra pagar" _(criefy)_ — 2026-12-02
- Turno conversacional: "Então deixamos para colocar isso no Vyntra 2.0 kkk" _(criefy)_ — 2026-12-02
- Turno conversacional: "Então faça um prompt para eu mandar pra você e você fazer tudo que eu pedi" _(criefy)_ — 2026-12-02
- Turno: Usuário pediu "Quero que você construa a base do Vyntra 1.0 no projeto atual, seguindo exatamente o escopo abaixo. O módulo de criativo" → O Vyntra 1.0 está montado: planos e limites em um arquivo, checkout Pix, webhook que ativa a assinatura, painel "Meu plano e uso" e o item " _(criefy)_ — 2026-12-02

## Imagens e Identidade Visual (DIRETRIZ OFICIAL CRIEFY)

1. TODA FOTO DO SITE sai de `node .zheus/imagem.cjs "descrição" assets/nome.jpg 1600x900 --busca "assunto em inglês"`. A plataforma tenta o Gemini, depois um banco de fotos livre e, sem foto, desenha uma ilustração do assunto. Use no código o caminho devolvido em `usarNoCodigo`.
2. É TERMINANTEMENTE PROIBIDO usar links de imagens do Unsplash (images.unsplash.com), Pexels, Pixabay, Google ou de outros sites, e baixar imagens com curl ou wget: link externo quebra, repete foto e pode ter direito autoral. Os `src` das imagens devem apontar EXCLUSIVAMENTE para caminhos locais salvos em assets/ (ou o caminho devolvido em `usarNoCodigo`).
3. LINKS FORNECIDOS PELO CRIADOR: Sempre que o usuário fornecer URLs de imagens ou logos, incorpore-os com prioridade máxima.

## Aplicações e Sites com Geração de Imagem por IA:
Se o site/projeto que você está criando for um SaaS de Geração de Imagens ou tiver botão "Gerar Imagem":
- O JavaScript do index.html DEVE fazer requisição para o endpoint nativo do servidor CrieFy:
  `const res = await fetch("/api/ai/generate-image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: textoDoPrompt, aspectRatio: "1:1" }) });`
  `const data = await res.json(); const urlRealDaImagem = data.imageUrl;`
- Não use serviços de imagem de terceiros nem imagens falsas: use sempre a API do CrieFy acima.

## Prévia sempre visível (OBRIGATÓRIO)

1. Depois de editar qualquer HTML ou JavaScript, rode `node .zheus/checar-previa.cjs` antes de encerrar. Se ele apontar erro, corrija exatamente o ponto indicado e rode de novo até ele responder "Prévia OK".
2. Ao acrescentar CSS dentro de um <style>, insira as regras ANTES do </style>; nunca apague o </style> nem o </script>. Em HTML, <script ... />, <iframe ... /> e <style /> não fecham a tag.
3. Se o usuário disser que a prévia sumiu, ficou preta, branca ou vazia, rode primeiro `node .zheus/checar-previa.cjs` e corrija o que ele apontar antes de qualquer outra mudança. Não reescreva o projeto inteiro para isso.
4. Em arquivos grandes, prefira edições pontuais (Edit) a reescrever o arquivo inteiro: arquivo cortado ao salvar deixa a página sem o final.

<!-- CRIEFY:MEMORIA:FIM -->
