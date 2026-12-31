# A-HA. — plataforma de atendimento

## Produção

A home e o painel são arquivos estáticos publicados pela Vercel. A configuração em `vercel.json` encaminha as rotas de API e webhook para a função Supabase `ara-api`, cujo código está em `edge-api.js`. O banco Supabase guarda contas, sessões, cadastros fiscais, planos e conversas. O serviço responde com regras e perguntas frequentes cadastradas. Ainda não há modelo de IA integrado.

O plano Lite usa o número central e permite até 10 respostas por dia por negócio. Há um limite compartilhado de 900 envios em 31 dias para esse número. O plano Business usa o número e as credenciais Meta do cliente.

O acesso por e-mail usa senha e código enviado por e-mail. A recuperação de senha envia outro código com validade de 10 minutos e até cinco tentativas. O acesso Google usa o fluxo PKCE. As sessões do aplicativo são guardadas por cookie seguro com validade de sete dias. Os segredos Meta são guardados no Supabase Vault. A tabela privada armazena apenas referências aos segredos; as colunas de credenciais em texto simples foram removidas das tabelas públicas. A Edge Function acessa os valores por RPCs restritas ao backend.

## Desenvolvimento local

Requer Node.js 24. Copie `.env.example` para `.env` e execute `node --env-file=.env server.js`. O servidor local usa arquivos e tem recursos antigos. Ele não reproduz integralmente o cadastro, autenticação e rotas da função de produção. Use a função `edge-api.js` para verificar comportamentos de produção.

`npm run build` cria `dist/` apenas com as imagens referenciadas nos arquivos públicos. `npm test` verifica o servidor local e exercita o roteador da função de produção sem acessar contas reais, incluindo validação HMAC e enfileiramento do webhook, worker autenticado, deduplicação, retry e dead-letter queue. O envio real Meta/Brevo, o fluxo Google e a aceitação ambígua da Meta após falha de rede ainda precisam de testes adicionais.

## Banco de dados

Os SQLs anteriores estão na raiz do projeto. A instalação inicial começa por `schema.sql`, seguida pelos arquivos de evolução conforme as dependências e os nomes de tabela. Arquivos existentes incluem `schema-followup.sql`, `schema-admin.sql`, `schema-index.sql`, `schema-fiscal.sql`, `schema-email-2fa.sql`, `schema-auth-rate-limit.sql`, `schema-user-onboarding.sql`, `schema-plan-request.sql`, `schema-lite-send-id.sql` e `schema-password-reset.sql`. As funções `ara_reserve_lite_send_id` e `ara_finish_password_reset` são necessárias para a versão atual da API. A primeira migration versionada está em `supabase/migrations/20261231000000_cleanup_expired.sql`; os SQLs anteriores ainda precisam ser organizados em uma sequência reproduzível.

O Supabase Cron executa `aha-cleanup-expired` a cada hora. Ele remove sessões e códigos expirados, tentativas de login com mais de um dia, sessões de chat com mais de um dia, IDs de mensagens processadas e contadores Lite com mais de 31 dias. As conversas de clientes e os dados de cadastro não entram nessa limpeza; a política de retenção deles ainda precisa ser definida.

## Pendências antes da comercialização

São necessários política de privacidade com prazos de retenção, exclusão de conta, testes de falhas e reentregas do webhook, revisão do limite compartilhado do Lite e proteção adicional dos tokens Meta. O webhook agora valida HMAC e persiste cada mensagem na fila antes de responder 2xx; o worker processa em segundo plano a cada minuto, com retry e DLQ. A entrega é at-least-once: ainda existe uma janela de duplicação se a Meta aceitar o envio e o worker cair antes de confirmar a mensagem na fila. É necessário monitorar e operar a DLQ, testar replays/reconciliação e validar a integração com credenciais reais antes de ativar um número comercial.
