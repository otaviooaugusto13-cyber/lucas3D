# Studio 3D — site + painel ADM

Site estático (HTML + CSS + JavaScript com ES Modules) conversando direto com o **Firebase** (Authentication, Firestore e Storage). Não existe servidor próprio.

| Arquivo | Função |
|---|---|
| `index.html` · `style.css` · `app.js` | Site público: comparador antes & depois, portfólio, orçamento com régua de escala e catálogo, Pix, rastreio com diário e chat |
| `admin.html` · `admin.js` | Painel ADM (fila/Kanban, alertas ao vivo, ficha de bancada, custos e lucro, estoque, chat, preços, catálogo, portfólio, equipe) |
| `firebase.js` | Configuração do Firebase + constantes e utilitários compartilhados |
| `firestore.rules` · `storage.rules` | Regras de segurança (**obrigatório publicar**) |

## ⚠️ Atualizando de uma versão anterior

1. **Por que o login falhava em silêncio:** o `firebase.js` anterior tinha um erro de sintaxe na função `esc` (as entidades HTML `&quot;` etc. viraram aspas soltas). Como o painel e o site importam esse arquivo, **nenhum dos dois executava**. Está corrigido. Copie os arquivos direto do pacote, sem passar o código por editores ou visualizadores que convertam HTML.
2. **Publique de novo `firestore.rules` e `storage.rules`.** Sem isso, catálogo, estoque, comprovantes e diário ficam bloqueados.
3. O `firebaseConfig`, o `WHATSAPP` e o acesso provisório foram preservados. Pedidos antigos continuam funcionando (os que estiverem “Na Fila” aparecem como **NOVO** até você marcar como visto).

## 1. Configurar (10 minutos)

1. [console.firebase.google.com](https://console.firebase.google.com) → criar projeto → **Adicionar app Web** → copie o `firebaseConfig` para `firebase.js`. Troque também o `WHATSAPP` (ou altere depois no painel, aba *Preços e Prazos*).
2. **Authentication → Método de login → E-mail/senha → Ativar.**
3. **Firestore Database** → criar banco (modo produção) → aba *Regras* → cole `firestore.rules` → **Publicar**.
4. **Storage** → começar → aba *Regras* → cole `storage.rules` → **Publicar** (o Google pode pedir permissão para o Storage consultar o Firestore — aceite; é como o Storage sabe quem é ADM).
5. Teste local: `npx serve .` e abra `http://localhost:3000`. Hospedagem: `firebase init hosting` + `firebase deploy` (ou qualquer hospedagem estática). Em *Authentication → Configurações → Domínios autorizados* adicione o domínio publicado.

> Não abra os arquivos com `file://` — módulos ES exigem `http(s)`.

## 2. Primeiro acesso ao painel (`/admin.html`)

- O acesso provisório de instalação **não aparece mais na tela de login** nem no site público. Para o primeiro acesso, use o usuário e a senha provisórios definidos em `admin.js` (veja a seção de instalação). Na primeira vez o sistema cria sozinho uma conta técnica no Firebase Authentication e a registra como *Admin Master provisório*.
- Vá em **Equipe ADM**, cadastre seu **Admin Master** com e-mail real e senha forte, entre com ele e use **“Desativar acesso provisório”** no cartão da própria aba Equipe ADM (o aviso vermelho do topo some assim que existir um Admin Master). A partir daí o login provisório deixa de funcionar (a regra `bootAberto()` fecha a porta).
- **Atenção:** o acesso provisório é uma credencial padrão (quem ler o código a conhece). Use apenas durante a configuração e desative em seguida.
- Com a tabela vazia, o painel mostra **“⚡ Inicializar tabela base”**: um clique cria as opções marcadas como **“exemplo”**, com valores fictícios. Nada é criado sem esse clique. A partir dele o site **aceita pedidos**, então ajuste os preços em seguida.
- Enquanto a tabela está vazia, o site mostra um aviso com **“Ver demonstração”** (valores fictícios, envio desativado). Não há mais atalho público para o painel: a equipe acessa digitando `/admin.html` na URL.

### Se o login mostrar um erro
A própria caixa de login explica o que fazer:

| Mensagem / código | O que fazer |
|---|---|
| Firebase não configurado | preencher `firebaseConfig` em `firebase.js` |
| `auth/configuration-not-found` | Authentication → *Vamos começar* |
| `auth/operation-not-allowed` | Authentication → Método de login → **E-mail/senha** → Ativar |
| `auth/admin-restricted-operation` | Authentication → Configurações → Ações do usuário → permitir criação |
| `permission-denied` | publicar `firestore.rules` (e `storage.rules`) |
| Firestore não respondeu | criar o banco em Firestore Database |
| `auth/unauthorized-domain` | adicionar o domínio em Domínios autorizados |
| Conta provisória com outra senha | excluir `admin@studio3d.app` em Authentication → Users |

### Níveis de acesso
- **Admin Master**: tudo (preços, portfólio, equipe, exclusões).
- **Produção**: fila/Kanban, checklist, pagamento/produção, custos, diário, comprovantes, ajuste de gramas no estoque e chat. Não altera preços, catálogo, portfólio nem equipe (as *regras* impõem isso, não só a interface).

Novos administradores são criados por uma segunda instância do Firebase no navegador, então **sua sessão não cai**. Deixando a senha vazia, a pessoa recebe um e-mail para definir a própria senha (convite). *Desativar* bloqueia o acesso na hora; *Remover* apaga a permissão (a conta de login em si pode ser apagada no console do Firebase).

## 3. Como usar as novidades

| Recurso | Onde configurar |
|---|---|
| **Antes & Depois** na home | Portfólio: envie *foto pronta* + *foto crua* (mesmo enquadramento), altura e camada, e marque **Destaque**. Sem peça cadastrada aparece uma ilustração identificada como demonstrativa. |
| **Régua de escala** | Preços → Tamanho: campo *Altura (cm)*. Se vazio, usa o número do nome (“22 cm”). |
| **Catálogo de modelos** | Aba *Catálogo*: nome, foto, acréscimo e dias extras. |
| **Prazo por etapa** | Campo *Dias extras* em cada opção e modelo. Prazo = `(pedidos na fila + 1) × dias por pedido + dias extras`. |
| **Pix** | Preços → *Prazos, contato e Pix*: chave e nome. Com a **cidade** preenchida, o site também oferece o *Pix Copia e Cola* (com o valor na confirmação; sem valor no rastreio). **Faça um pagamento de teste** antes de divulgar. |
| **Comprovante** | O cliente envia pela confirmação ou pelo rastreio; aparece no pedido. O status de pagamento **não muda sozinho**: confira o extrato. |
| **Diário de produção** | No pedido: *📷 Foto de progresso*. |
| **Alertas** | Badges ao vivo com o painel aberto. O som é opcional (botão no topo) e o navegador só o libera após um clique. Não há notificação com o painel fechado. |
| **Ficha de bancada** | *🖨 Imprimir ficha* → *Imprimir / Salvar PDF*. |
| **Estoque** | Preços → Filamento: estoque (g), consumo médio, limite de alerta e *pausar ao zerar*. A baixa acontece uma vez, quando o pedido sai de “Na Fila”. Voltar a etapa ou excluir o pedido **não** devolve gramas: ajuste manualmente. |
| **Custos e lucro** | No pedido: *💰 Custos & detalhes*. KPI *Lucro líquido* = receita recebida − custos lançados (não considera impostos, energia ou horas se você não lançar). |

## 4. Modelo de dados (Firestore)

| Coleção | Conteúdo | Quem lê / escreve |
|---|---|---|
| `admins/{uid}` | nome, email, nivel (`master`/`producao`), ativo | só equipe |
| `opcoes/{id}` | tipo, nome, desc, valor, ativo, diasExtras, alturaCm, semEstoque | leitura pública · escrita Master (Produção só `semEstoque`) |
| `estoque/{opcaoId}` | gramas, consumoG, alertaG, pausarZerado | **privado** (equipe) |
| `catalogo/{id}` | nome, desc, valor, diasExtras, ativo, fotoUrl, fotoPath | leitura pública · escrita Master |
| `config/geral` · `config/seguranca` | diasPorPedido, whatsapp, pixChave, pixNome, pixCidade · bootstrapDesativado | leitura pública · escrita Master |
| `portfolio/{id}` | titulo, descricao, categorias[], fotoUrl, fotoCruaUrl, altura, camada, youtube, destaque | leitura pública · escrita Master |
| `pedidos/{id}` | ticket, nome, **fone**, obs, referencias[], specs, modelo, total, pagamento, producao, prazo, **custos**, checklist, estoqueBaixa, vistoEm | **privado** — cliente só *cria*; equipe lê/edita |
| `tickets_publicos/{TK-0001}` | **somente** ticket, producao, pagamento, prazo, criadoEm | leitura pública · equipe atualiza |
| `tickets_publicos/{TK}/progresso/{id}` | url, path, etapa, legenda | leitura pública · escrita equipe |
| `comprovantes/{id}` | ticket, path, nome, tipo, vistoEm | visitante só *cria*; equipe lê |
| `contadores/tickets` | ultimo | só pode avançar de 1 em 1 |
| `chats/{uuid}` + `mensagens/{id}` | nome, ticket, não lidas, mensagens | o UUID (no navegador do visitante) é a “chave”; listagem só equipe |

**Storage:** `referencias/` e `comprovantes/{TK}/` → visitante *envia* (< 8 MB), só a equipe *lê*. `progresso/`, `portfolio/` e `catalogo/` → leitura pública.

## 5. Como cada pedido funciona

1. Cliente monta o orçamento, envia referências **ou** escolhe um modelo do catálogo e confirma.
2. Uma **transação** incrementa o contador e grava `pedidos/{id}` + o espelho `tickets_publicos/TK-0001`.
3. Mudar *Produção* ou *Pagamento* no painel atualiza pedido **e** espelho juntos.
4. Receita confirmada = valor realmente recebido (`Pago Integral` = total; `Sinal Pago` = sinal informado).

## 6. Limites conhecidos (honestidade técnica)

- **Total e prazo são calculados no navegador do cliente.** As regras não recalculam preço; confira o detalhamento antes de aceitar. Para blindar 100%, mova a criação do pedido para uma Cloud Function.
- **Tickets são sequenciais.** Quem adivinhar `TK-0007` vê status, previsão e **fotos do diário** (sem nome, telefone ou valores) e pode enviar um comprovante para esse ticket.
- Visitantes enviam arquivos sem login (referências e comprovantes). Ative o **Firebase App Check** e um alerta de orçamento no Google Cloud contra abuso.
- Comprovante enviado **não prova pagamento**.
- A chave Pix é pública. Se não quiser expor CPF ou telefone, use uma chave aleatória.
- “Criar conta” no Firebase Auth fica habilitado, mas ter conta não dá acesso: tudo exige documento ativo em `admins/{uid}`. Enquanto o acesso provisório não for desativado, **qualquer pessoa pode entrar como Master**.
- Excluir um admin remove a permissão, não a conta de login.
- Consultas usam apenas índices simples.

## 7. Identidade e acesso (Studio 3D)

- O nome de marca público é **Studio 3D** (cabeçalho, título, rodapé, textos, ficha de bancada, painel). Para trocar, procure por `Studio` / `Studio<b>3D</b>` em `index.html`, `admin.html`, `app.js`, `admin.js`.
- O painel continua em `/admin.html`, sem link público no site (nem no cabeçalho nem no rodapé).
- **E-mail da conta técnica mudou** para `admin@studio3d.app` (`BOOT_EMAIL` em `firebase.js` e regra em `firestore.rules`). **Republique o `firestore.rules`.** Se você já usava a conta antiga `admin@lucas3d.app`, ela deixa de ter o papel provisório: entre com o seu Admin Master real (e-mail cadastrado) ou recrie o acesso provisório.
- O `projectId`/`authDomain`/`storageBucket` (`lucas3d-b8a57`) são identificadores internos do Firebase e **não foram alterados**; não aparecem para o visitante.

## 8. Envio de fotos (sem Firebase Storage)

O Storage exige o plano Blaze em projetos novos. Por isso, **catálogo, portfólio, diário de produção e fotos de referência são guardados dentro do próprio Firestore** (plano gratuito), como texto base64 no documento.

- `upload.js` valida o formato (JPG, PNG, WEBP; HEIC só se o navegador abrir), corrige a orientação e reduz a foto até caber: ~260 KB no catálogo/portfólio/diário e ~100 KB por referência (máx. 6 por pedido, pois o documento aceita 1 MiB).
- Erros aparecem na tela (linha de status sob o formulário), não só em avisos rápidos.
- Limite: fotos ficam menores (até ~1200 px no catálogo e ~900 px nas referências). Para fotos em alta resolução, use o plano Blaze + Storage (volte a usar `enviarFoto` em `upload.js`).
- **Comprovantes Pix** ainda usam o Storage: sem ele, o site orienta o cliente a mandar o comprovante pelo WhatsApp.
- Não é preciso republicar regras para essas fotos.

---

## Atualização v3 — cupons, avaliações, busca por WhatsApp e novo visual

**⚠️ Republique `firestore.rules`** (Firestore → Regras → Publicar). Sem isso, cupons e a busca por WhatsApp não funcionam (o pedido normal continua funcionando). `storage.rules` não mudou.

### Cupom de desconto
- ADM → aba **Cupons e Avaliações** (Admin Master): crie o cupom (código, % ou R$, pedido mínimo, validade, limite de usos), ative/desative, edite, zere usos ou exclua.
- No site, o campo **Cupom de desconto + Aplicar** fica dentro do *Resumo do pedido*. O cupom é validado no banco (ativo, validade, limite, mínimo), mostra `- R$ XX,XX`, pode ser removido e o **Total** é recalculado a cada mudança.
- Ao confirmar, o cupom é conferido de novo dentro da transação do ticket; o contador `usos` sobe +1 e o pedido guarda `cupom`, `subtotal`, `desconto` e `total` (aparece no cartão do pedido e na ficha de bancada).
- Limite conhecido: como o total já era calculado no navegador, as regras conferem `total = subtotal − desconto`, cupom existente e ativo, mas não recalculam o valor do desconto.

### Avaliações
- Seção **Avaliações** no site, alimentada pela aba *Cupons e Avaliações* do ADM. **Não há depoimentos inventados**: enquanto não houver nenhum cadastrado, aparece um aviso neutro. Publique só depoimentos reais, com autorização.

### Rastrear ticket por código ou WhatsApp
- A busca por WhatsApp usa a coleção `buscas_fone`, cujo id é um **hash SHA-256** do número (o telefone não fica legível no banco público e não há listagem). Só pedidos feitos **depois** desta versão entram nesse índice; os antigos continuam sendo achados pelo código.

### Outras mudanças
- Espera estimada nunca negativa ("Imediata" quando ≤ 0); selo "Ilustração demonstrativa" removido.
- Categoria de orçamento vazia: mostra aviso elegante, aparece como **A combinar** no resumo e é anotada nas observações do pedido.
- Etapas 1–7 com destaque conforme o preenchimento, aviso amigável no "Confirmar pedido" quando falta nome/WhatsApp, máscara de telefone.
- FAQ, logo geométrica, cards de acabamento renovados, botão de chat em pílula "Dúvidas?", mais contraste e espaçamento.
- Edite os textos do FAQ (`index.html`) para refletir exatamente os seus materiais, prazos e formas de entrega.
- Upload de fotos (`upload.js`) e `/admin.html` não foram alterados.
