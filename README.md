# A-HA. — plataforma de atendimento

## Produção

A home e o painel são arquivos estáticos publicados pela Vercel. A configuração em `vercel.json` encaminha as rotas de API e webhook para a função Supabase `ara-api`, cujo código está em `edge-api.js`. O banco Supabase guarda contas, sessões, cadastros fiscais, planos e conversas. O serviço responde com regras e perguntas frequentes cadastradas. Ainda não há modelo de IA integrado.

O plano Lite usa o número central e permite até 10 respostas por dia por negócio. Há um limite compartilhado de 900 envios em 31 dias para esse número. O plano Business usa o número e as credenciais Meta do cliente.

O acesso por e-mail usa senha e código enviado por e-mail. A recuperação de senha envia outro código com validade de 10 minutos e até cinco tentativas. O acesso Google usa PKCE. As sessões do aplicativo usam cookie seguro com validade de sete dias.

As credenciais Meta são guardadas no Supabase Vault. As tabelas públicas não mantêm tokens Meta em texto simples; a Edge Function lê e grava segredos por RPCs restritas ao backend.

## Webhook e processamento assíncrono

O webhook valida HMAC da Meta, valida o envelope e persiste cada mensagem na fila durável `pgmq` antes de responder 2xx. A inbox mantém checkpoints transacionais para registrar a mensagem recebida uma única vez e impedir reenvio automático quando o resultado externo é ambíguo. A inbox privada deduplica pelo `message_id`. Um worker autenticado por segredo do Vault é disparado a cada minuto pelo `pg_cron`, lê lotes de até cinco mensagens e usa visibilidade inicial de 300 segundos e timeout de 15 segundos por chamada Meta.

Falhas recebem backoff exponencial de 300, 600, 1.200 e 2.400 segundos. Após cinco tentativas, a mensagem vai para a dead-letter queue (`ara_webhooks_dlq`). A limpeza diária remove inbox e arquivos processados após 30 dias e arquivos arquivados da DLQ após 90 dias. Mensagens ainda ativas na DLQ não são eliminadas automaticamente.

A fila usa redelivery at-least-once, mas cada resposta externa tem uma trava de tentativa única: depois de iniciar o envio, um resultado ambíguo não é reenviado automaticamente; a mensagem vai para DLQ para reconciliação manual. Isso evita duplicação automática, mas pode exigir intervenção quando não é possível provar se a Meta aceitou a resposta. Ainda faltam alertas de backlog e uma ferramenta administrativa auditada para inspecionar e reexecutar a DLQ.

## Desenvolvimento local

Requer Node.js 24 ou superior. Copie `.env.example` para `.env` e execute `node --env-file=.env server.js`. O servidor local usa arquivos e tem recursos antigos; ele não reproduz integralmente o cadastro, autenticação e rotas da função de produção. Use `edge-api.js` para verificar comportamentos de produção.

O workflow `.github/workflows/ci.yml` está configurado para Node.js 24 e executa sintaxe, testes e build em push/PR; a primeira execução ainda não foi confirmada pelo conector. `npm run build` cria `dist/`. `npm test` verifica o servidor local e exercita o roteador de produção sem acessar contas reais, incluindo validação HTTP, HMAC, enqueue, worker, deduplicação, retry, DLQ, Vault e roteamento Lite. O envio real Meta/Brevo, o fluxo Google e a aceitação ambígua da Meta ainda exigem testes adicionais.

## Banco de dados e migrations

A instalação inicial parte de `schema.sql` e dos arquivos de evolução existentes na raiz. As migrations versionadas em `supabase/migrations/` devem ser aplicadas em ordem cronológica.

- `20261231092350`–`20261231092440`: histórico de sessões Lite por negócio/telefone, `search_path` das funções `SECURITY DEFINER`, default privileges do owner `postgres` e índices.
- `20261231092949`–`20261231093136`: Supabase Vault para credenciais Meta, remoção das colunas públicas em texto simples e RLS na tabela privada de referências.
- `20261231093534`–`20261231095624`: filas pgmq, inbox deduplicada, autenticação do worker, cron, ACK/DLQ atômicos, sessão Lite ativa por telefone, backoff exponencial, retenção, checkpoints idempotentes e trava de tentativa única para respostas externas.

A tabela `ara_chat_active_sessions` representa o único negócio Lite ativo por telefone no número central. O comando `INICIAR CODIGO` troca explicitamente o destino ativo; o histórico segue particionado por `(code, phone)`.

O Supabase Cron também executa `aha-cleanup-expired` a cada hora para remover sessões e códigos expirados, tentativas antigas, IDs de mensagens processadas e contadores Lite vencidos.

## Pendências antes da comercialização

- Configurar credenciais Meta reais e executar teste ponta a ponta de webhook, envio e status callback.
- Projetar reconciliação de estado ambíguo quando a Meta aceita o envio mas a confirmação não chega ao worker.
- Implementar alertas e operação auditada da DLQ.
- Resolver grants/default privileges preexistentes de `supabase_admin` e o grant direto de `service_role` na view `vault.decrypted_secrets`.
- Aplicar retenção/expurgo dos logs históricos que registraram cabeçalhos Cookie; as sessões persistidas foram revogadas.
- Executar teste multiempresa real, carga, restore de backup, pentest e revisão LGPD.

O projeto tem fila durável e worker em produção, mas ainda não possui certificação 10/10 nem liberação irrestrita para escala comercial.
