# ARA — atualização da auditoria técnica (2026-12-31)

## Estado de produção verificado

- Supabase project `ara` em `ACTIVE_HEALTHY`.
- Edge Function `ara-api` versão 29, status `ACTIVE`, `verify_jwt=false`.
- Edge Function mantém HMAC para webhooks Meta e autenticação própria das rotas de API.
- Credenciais Meta armazenadas no Supabase Vault; colunas de segredos removidas de `ara_businesses` e `ara_settings`.
- Sessões de aplicação revogadas após detecção de cabeçalhos Cookie nos logs; tabela `ara_sessions` verificada vazia.
- Filas duráveis `ara_webhooks` e `ara_webhooks_dlq` criadas com pgmq.
- Inbox privada com chave única `message_id` previne enqueue duplicado de reentregas.
- Worker autenticado por segredo do Vault, executado a cada minuto via pg_cron; execuções de cron foram registradas como `succeeded`; o smoke test mais recente retornou HTTP 200.
- Worker lê lotes de até cinco mensagens, usa visibilidade inicial de 300 segundos, timeout de disparo pg_net de 120 segundos, timeout de 15 segundos por chamada Meta e backoff exponencial de 300/600/1.200/2.400 segundos e envia para DLQ após cinco tentativas. A RPC de enqueue valida o envelope e a consistência do ID. Checkpoints SQL registram inbound e outbound uma única vez; resultado Meta ambíguo suprime o reenvio automático e encaminha para DLQ.
- O comando salvo no pg_cron chama função privada; o token não fica em texto claro no comando.
- Roteamento Lite determinístico: `ara_chat_active_sessions.phone` identifica um único negócio ativo por telefone; o histórico é separado por `(code, phone)`.

## Testes executados

- `npm test`: 16/16 aprovados.
- `node --check edge-api.js` e `node --check edge-api.test.js`: aprovados.
- `npm run build`: aprovado, 28 arquivos e 17 imagens em `dist/`.
- Teste SQL transacional de enqueue/claim/ACK: aprovado.
- Teste SQL transacional de cinco leituras, backoff exponencial e transferência para DLQ: aprovado.
- Teste SQL transacional de registro inbound idempotente, reserva de resposta, estado `unknown`/`sent`, bloqueio de duplicação e ACK: aprovado.
- Limpeza de retenção executada; remove inbox processada após 30 dias e arquivos de DLQ arquivados após 90 dias.
- Vercel production deployment do commit de sincronização: `READY` e aliases de produção atualizados.
- Verificação de autorização: `anon` não executa enqueue/claim; `service_role` executa; tabelas privadas com RLS.
- Chamada interna do worker via pg_net: HTTP 200 com fila vazia.

## Riscos e pendências reais

1. **Sem credenciais Meta reais:** não foi possível testar callback Meta real, envio de WhatsApp, status callback ou falha de rede após aceite.
2. **Resultado Meta ambíguo:** cada resposta externa tem uma trava de tentativa única. Se o worker cair após iniciar o envio e antes de registrar o sucesso, a reexecução não envia novamente; o evento segue para DLQ. Isso reduz duplicações automáticas, mas pode exigir intervenção se a Meta não aceitou. Falta reconciliação, alertas de backlog e operação administrativa auditada de replay/descartar DLQ.
3. **Privilégios Supabase:** `service_role` ainda possui grant preexistente SELECT/DELETE em `vault.decrypted_secrets`, concedido por `supabase_admin`; a conexão atual não pode revogar grants de outro grantor. Os default privileges de `supabase_admin` também permanecem pendentes.
4. **Logs históricos:** cabeçalhos Cookie foram registrados em logs. Duas sessões persistidas foram revogadas e não há sessões ativas; retenção/expurgo dos logs históricos precisa ser tratado nos controles administrativos do projeto.
5. **Testes de release ausentes:** sem pentest, teste de carga, teste de isolamento com duas contas reais, envio real Meta/Brevo ou restauração de backup validada.
6. **Node local:** runtime de auditoria foi Node 22.16.0, abaixo de `engines.node >=24`; Vercel está configurada em Node 26.x.

## Conclusão

O processamento síncrono do webhook foi substituído por fila durável e worker em produção, com backoff exponencial, retenção agendada, checkpoints de efeitos e trava de tentativa única para respostas externas. As correções de credenciais Meta, sessões e validação HTTP permanecem. O projeto ainda **não está certificado como 10/10** e não deve ser declarado pronto para escala comercial irrestrita até que os itens acima sejam encerrados e os testes reais sejam executados.

- Workflow GitHub Actions configurado para Node 24 (sintaxe, testes e build). A primeira execução falhou antes dos testes porque faltava `package-lock.json`; o lockfile foi adicionado no commit `fdc04495b03a05ca293226d4782dda0c9b3d46ec`. A execução CI #4 desse commit concluiu `success`: setup Node 24.24.0, `npm ci`, verificações de sintaxe, `npm test` e `npm run build` passaram. O build local anterior segue sendo Node 22.16.0; Vercel usa Node 26.x.
