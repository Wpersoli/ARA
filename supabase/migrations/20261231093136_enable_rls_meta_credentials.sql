-- Defesa em profundidade: somente as funções SECURITY DEFINER acessam a tabela privada.
alter table private.ara_meta_credentials enable row level security;
