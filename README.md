# ARA — protótipo para teste

O plano Lite usa um número central para diferentes negócios. Cada negócio recebe um código e um link `wa.me` exclusivo com mensagem inicial `INICIAR CÓDIGO`. O plano Business usa o número e a conexão Meta do próprio cliente.

## Rodar localmente

Requer Node.js 24. Copie `.env.example` para `.env` e execute:

```powershell
node --env-file=.env server.js
```

Abra `http://127.0.0.1:3000` para a página pública. O painel está em `/painel`. A página aberta como arquivo (`file://`) não funciona, pois precisa do servidor.

No painel, **Experimente sem cadastro** permite fazer perguntas ao negócio fictício Café Exemplo. Usa a mesma lógica de respostas do atendimento, mas não envia mensagens ao WhatsApp nem cria contatos. Depois, cadastre uma conta para testar com informações do seu próprio negócio.

O comerciante cria uma conta com e-mail, senha e nome do negócio. Depois pode editar horário, serviços, respostas frequentes e saudação. Toda conta nova começa com plano **pendente**. Somente a conta cujo e-mail está em `ADMIN_EMAIL` pode ativar Lite ou Business na seção **Administração** do painel. Essa conta deve existir antes de configurar `ADMIN_EMAIL`; o cadastro com o e-mail reservado é bloqueado. As contas e credenciais Meta dos clientes ficam em `data/businesses.json`; o arquivo não deve ser publicado. Cada comerciante vê apenas seus dados. As sessões de login são armazenadas em memória e expiram ao reiniciar o servidor.

O plano **Lite** usa o número central configurado em `PUBLIC_WHATSAPP_NUMBER`. O servidor limita cada negócio a **10 respostas automáticas por dia** no horário de São Paulo, incluindo a saudação inicial. Também mantém o limite global conservador de 900 envios em 31 dias para o número central. Os contadores ficam em `data/lite-sends.json` e `data/sends.json`.

O plano **Business** usa o número do próprio cliente e sua conexão com a WhatsApp Business Platform. O administrador informa número, Phone Number ID, token de acesso, App Secret e token de verificação; o webhook desse cliente é `/webhook/CÓDIGO`. O ARA não impõe limite diário nesse plano; os limites e preços da Meta continuam aplicáveis. O link do cliente abre seu próprio número sem código. Nenhuma credencial Meta é devolvida nas APIs do comerciante ou na listagem administrativa.

## Publicação

A Vercel executa `node build-static.js` e publica apenas os arquivos da pasta `dist/` (home, painel, estilos, scripts e artes). O arquivo `vercel.json` encaminha `/api/*` e `/webhook*` para a Edge Function `ara-api` da Supabase. A função `edge-api.js` usa o banco Supabase para contas, sessões, planos, contatos e contadores do Lite. As tabelas são criadas por `schema.sql`, `schema-followup.sql`, `schema-admin.sql` e `schema-index.sql`, nessa ordem. Os valores reais do número central e do administrador são configurados no banco, fora do GitHub. As tabelas têm RLS habilitado sem políticas públicas; apenas a função do servidor usa a chave de serviço.

Os comandos locais abaixo usam `server.js` e os arquivos em `data/` para desenvolvimento. O site publicado usa a Edge Function e o banco; suas sessões e dados não dependem do computador local.

Cada negócio também vê sua própria lista de contatos e o histórico das últimas 50 mensagens de cada contato. Esses registros ficam em `data/contacts/CÓDIGO.json` e só são criados quando a pessoa inicia uma conversa pelo link do negócio. O mesmo telefone pode aparecer em listas de negócios diferentes sem misturar as conversas. No Lite, o código recebido mais recentemente define qual negócio está ativo para aquele telefone durante a sessão de 24 horas; para trocar de negócio, a pessoa deve enviar o link ou código do outro negócio. No Business, cada cliente usa seu próprio número e webhook.

## Teste com WhatsApp

As respostas atuais usam regras e perguntas frequentes cadastradas pelo comerciante. Não há chamadas para API de IA paga. O painel permite testar essas respostas sem custo externo.

O número central de teste fica apenas no `.env` local e na configuração privada do banco hospedado. Para mensagens reais, ainda é necessário conectá-lo à WhatsApp Business Platform, com `META_VERIFY_TOKEN`, `META_APP_SECRET`, `META_ACCESS_TOKEN` e `META_PHONE_NUMBER_ID`. O webhook é `/webhook` e precisa de URL HTTPS pública. O servidor valida a assinatura da Meta antes de processar eventos.

Segundo a [tabela de preços da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing#free-tier-of-monthly-service-messages), há 1.000 mensagens de serviço gratuitas por mês por número. O limite global Lite de 900 é conservador e só controla os envios feitos **por este servidor**. Se outros sistemas usarem o mesmo número pela API, é preciso considerar esses envios também. O serviço não envia modelos de marketing, utilidade ou autenticação.

O número já foi migrado para o aplicativo WhatsApp Business. Ainda falta a conexão compatível com a Business Platform; o aplicativo e a Cloud API são etapas distintas.

Para verificar o webhook durante o desenvolvimento, `webhook-proxy.js` pode publicar somente `/webhook` e `/webhook/CÓDIGO` por um túnel HTTPS temporário. Defina `WEBHOOK_PROXY_PORT` para uma porta livre e `WEBHOOK_UPSTREAM` para o servidor principal. O proxy depende do servidor principal e não deve substituir uma implantação estável.

## Antes de uso comercial

Este é um MVP técnico. Ainda faltam pagamento, verificação de e-mail, recuperação de senha, proteção contra tentativas repetidas de login, fila de mensagens e revisão de privacidade antes da comercialização.

