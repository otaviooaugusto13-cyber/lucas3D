# Lucas 3D — site + painel ADM

Site estático (HTML + CSS + JavaScript com ES Modules) conversando direto com o **Firebase** (Authentication, Firestore e Storage). Não existe servidor próprio.

| Arquivo | Função |
|---|---|
| `index.html` · `style.css` · `app.js` | Site público: hero, portfólio, acabamentos, orçamento interativo, rastreio de ticket e chat |
| `admin.html` · `admin.js` | Painel ADM (fila/Kanban, chat, preços, portfólio, equipe) |
| `firebase.js` | Configuração do Firebase + constantes e utilitários compartilhados |
| `firestore.rules` · `storage.rules` | Regras de segurança (**obrigatório publicar**) |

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
- Na aba **Preços e Prazos**, clique em *Popular opções iniciais (exemplo)* se quiser começar de um modelo — os itens entram marcados como **“exemplo”**, com valores fictícios que você deve ajustar. Nada é criado sem esse clique.

### Níveis de acesso
- **Admin Master**: tudo (preços, portfólio, equipe, exclusões).
- **Produção**: fila/Kanban, checklist, pagamento/produção e chat. Não altera preços, portfólio nem equipe (as *regras* impõem isso, não só a interface).

Novos administradores são criados por uma segunda instância do Firebase no navegador, então **sua sessão não cai**. Deixando a senha vazia, a pessoa recebe um e-mail para definir a própria senha (convite). *Desativar* bloqueia o acesso na hora; *Remover* apaga a permissão (a conta de login em si pode ser apagada no console do Firebase).

## 3. Modelo de dados (Firestore)

| Coleção | Conteúdo | Quem lê / escreve |
|---|---|---|
| `admins/{uid}` | nome, email, nivel (`master`/`producao`), ativo | só equipe |
| `opcoes/{id}` | tipo (`tamanho`/`filamento`/`qualidade`/`lixamento`/`pintura`), nome, desc, valor, ativo | leitura pública · escrita Master |
| `config/geral` · `config/seguranca` | diasPorPedido, whatsapp · bootstrapDesativado | leitura pública · escrita Master |
| `portfolio/{id}` | titulo, descricao, categorias[], fotoUrl, fotoPath, youtube, destaque | leitura pública · escrita Master |
| `pedidos/{id}` | ticket, nome, **fone**, obs, **referencias[]** (caminhos no Storage), specs, total, pagamento, producao, prazo, valorPago, checklist, chatId | **privado** — cliente só *cria*; equipe lê/edita |
| `tickets_publicos/{TK-0001}` | **somente** ticket, producao, pagamento, prazo, criadoEm | leitura pública · criado junto com o pedido; atualizado pela equipe |
| `contadores/tickets` | ultimo | só pode avançar de 1 em 1 |
| `chats/{uuid}` + `mensagens/{id}` | nome, ticket, não lidas, mensagens | o UUID (guardado no navegador do visitante) é a “chave” da conversa; listagem só equipe |

**Storage:** `referencias/{pedidoId}/…` → qualquer visitante *envia* (imagem < 8 MB), só a equipe *lê*. `portfolio/…` → leitura pública, escrita Master.

## 4. Como cada pedido funciona

1. Cliente monta o orçamento (preços vêm das `opcoes` ativas), anexa fotos e confirma.
2. Uma **transação** incrementa o contador, grava `pedidos/{id}` e o espelho `tickets_publicos/TK-0001` de uma vez e devolve o ticket `#TK-0001` com a previsão (`(pedidos ativos + 1) × dias por pedido`).
3. No painel, mudar *Produção* ou *Pagamento* atualiza pedido **e** espelho público na mesma operação (batch). O cliente vê Na Fila → Imprimindo → Lixando → Pintando → Pronto sem acesso a telefone, fotos ou valores.
4. Receita confirmada = soma do valor realmente recebido (`Pago Integral` = total; `Sinal Pago` = valor do sinal informado por você).

## 5. Limites conhecidos (honestidade técnica)

- **O total é calculado no navegador do cliente.** As regras não conseguem recalcular preço; um cliente malicioso poderia enviar total diferente. Por isso o painel mostra o detalhamento (`specs`) de cada pedido e a confirmação final é feita com o Lucas pelo chat/WhatsApp. Para blindar 100%, mova a criação do pedido para uma Cloud Function.
- Visitantes podem enviar imagens para `referencias/` sem login (necessário para o orçamento). Ative o **Firebase App Check** e defina limites de orçamento no Google Cloud para evitar abuso.
- “Criar conta” no Firebase Auth continua habilitado (é como os ADMs são criados pelo painel). Isso é seguro aqui porque **ter uma conta não dá acesso**: todas as regras exigem um documento ativo em `admins/{uid}`.
- O consultar-ticket expõe apenas o espelho público; quem souber/adivinhar `TK-0007` vê status e previsão desse pedido (sem nome, telefone ou fotos).
- Excluir um admin remove a permissão, não a conta de login do Authentication.
- Consultas usam apenas índices simples — não é necessário criar índices compostos.
