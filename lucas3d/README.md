# Lucas 3D — site + painel ADM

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

- Entre com usuário **`admin`** e senha **`admin`**. Na primeira vez o sistema cria sozinho uma conta técnica no Firebase Authentication e a registra como *Admin Master provisório*.
- Vá em **Equipe ADM**, cadastre seu **Admin Master** com e-mail real e senha forte, entre com ele e clique em **“Desativar admin/admin”** no aviso vermelho. A partir daí o login provisório deixa de funcionar (a regra `bootAberto()` fecha a porta).
- **Atenção:** `admin/admin` é uma credencial pública por definição (qualquer pessoa que leia o código a conhece). Use apenas durante a configuração e desative em seguida.
- Com a tabela vazia, o painel mostra **“⚡ Inicializar tabela base”**: um clique cria as opções marcadas como **“exemplo”**, com valores fictícios. Nada é criado sem esse clique. A partir dele o site **aceita pedidos**, então ajuste os preços em seguida.
- Enquanto a tabela está vazia, o site mostra um aviso com **“Ver demonstração”** (valores fictícios, envio desativado) e um atalho para o painel (`admin.html?inicializar=1`).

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
| Conta provisória com outra senha | excluir `admin@lucas3d.app` em Authentication → Users |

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
- “Criar conta” no Firebase Auth fica habilitado, mas ter conta não dá acesso: tudo exige documento ativo em `admins/{uid}`. Enquanto o `admin/admin` não for desativado, **qualquer pessoa pode entrar como Master**.
- Excluir um admin remove a permissão, não a conta de login.
- Consultas usam apenas índices simples.
