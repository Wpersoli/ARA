(function (root) {
  'use strict';
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const topics = [
    { id: 'plans', match: /plano|lite|business|limite|compar|diferenca/, text: 'O Lite permite até 10 respostas automáticas por dia por negócio, usando o número central do A-HA. e um link exclusivo. O Business usa o número e a conexão Meta do cliente, sem limite diário imposto pelo A-HA. Em ambos, cada negócio tem seus próprios contatos e respostas. A administração configura e ativa o plano.', link: ['Comparar planos', '/#planos'] },
    { id: 'price', match: /prec[oó]|valor|cust|pagar|pagamento|gratis|gratuit|mensal|compr|quanto custa/, text: 'Os valores comerciais são informados antes da contratação; o site ainda não publica uma tabela de preços. Custos da Meta e de eventual provedor são separados. Você pode experimentar a demonstração antes de contratar.', link: ['Experimentar demonstração', '/painel#demo'] },
    { id: 'signup', match: /cadastr|criar conta|comecar|inscrev|cpf|cnpj|document|como contratar|como contrata/, text: 'Para começar, acesse o cadastro e preencha os dados de acesso e do responsável ou negócio. Siga a confirmação por e-mail. Depois, use sua área privada para configurar as informações do atendimento. O cadastro, por si só, não ativa o envio de mensagens: o plano e a conexão precisam ser configurados.', link: ['Criar minha conta', '/cadastro'] },
    { id: 'connect', match: /conect|ativ|meta|numero|telefone|integr|api|whatsapp business/, text: 'O atendimento real começa depois da configuração e validação da conexão com a WhatsApp Business Platform. No Lite, o cliente entra pelo link exclusivo do negócio no número central do A-HA. No Business, usamos o número e a conexão Meta do próprio negócio. A demonstração funciona antes dessa conexão.', link: ['Como funciona', '/#como-funciona'] },
    { id: 'content', match: /funciona|configur|respost|intelig|automat|servic|horario de atendimento|program|conhecimento|o que.*ara|sobre.*ara/, text: 'O A-HA. automatiza respostas no WhatsApp a partir das informações do estabelecimento: horários, serviços e perguntas frequentes. Você edita esse conteúdo na área privada, sem precisar programar, e pode testar as respostas no painel antes de conectar o número. Mantenha as informações completas e atualizadas para orientar o atendimento.', link: ['Testar respostas', '/painel#demo'] },
    { id: 'contacts', match: /contato|lista|separa|negocio|estabelecimento/, text: 'Cada negócio mantém seus próprios contatos e respostas. Os contatos começam a entrar quando conversam pelo link exclusivo do estabelecimento. O serviço é voltado ao atendimento de quem inicia a conversa.', link: ['Conhecer o A-HA.', '/#o-ara'] },
    { id: 'login', match: /senha|login|entrar|codigo|autentic|minha conta|acesso|email|e-mail/, text: 'Use Entrar no topo do site para acessar sua conta e siga a etapa de confirmação por e-mail. Se o código não chegar, confira o endereço informado e a pasta de spam. Não envie sua senha ou códigos neste chat. Para ajuda com a conta, escreva para contato.ara@outlook.com.', link: ['Acessar painel', '/painel#login'] },
    { id: 'demo', match: /test|demonstr|experiment/, text: 'A demonstração pode ser usada sem conectar um número e não envia mensagens reais pelo WhatsApp. Ela permite conhecer como as respostas funcionam antes da ativação do atendimento.', link: ['Abrir demonstração', '/painel#demo'] },
    { id: 'human', match: /humano|atendente|suporte|falar com|ajuda/, text: 'Você pode falar com a equipe pelo e-mail contato.ara@outlook.com. Este chat esclarece informações públicas do A-HA.; ele não acessa sua conta, altera planos ou transfere a conversa automaticamente.', link: ['Enviar e-mail à equipe', 'mailto:contato.ara@outlook.com'] }
  ];
  function reply(input, context = {}, now = new Date()) {
    const question = normalize(input).slice(0, 1200);
    const pieces = []; const links = [];
    if (/que horas|hora atual|horas sao|horario agora/.test(question)) pieces.push('Agora são ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ', conforme o relógio do seu dispositivo (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ').');
    if (/que dia|qual.*data|data.*hoje|dia.*hoje|dia da semana/.test(question)) pieces.push('Hoje é ' + now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', conforme a data do seu dispositivo.');
    let found = topics.filter(topic => topic.match.test(question));
    if (!found.length && /^(e )?(isso|como assim|explique|mais detalhes|pode explicar)[?!. ]*$/.test(question) && context.topic) found = topics.filter(topic => topic.id === context.topic);
    for (const topic of found.slice(0, 3)) { pieces.push(topic.text); links.push(topic.link); }
    if (!pieces.length) {
      if (/^(oi|ola|bom dia|boa tarde|boa noite|obrigad[oa]|valeu)[!?. ]*$/.test(question)) pieces.push('Olá! Posso explicar os planos, o cadastro, a conexão com o WhatsApp e como testar o A-HA. Também informo a data e o horário do seu dispositivo. Qual é sua dúvida?');
      else pieces.push('Não tenho uma informação confirmada para essa pergunta. Sou um assistente automático baseado no conteúdo público do A-HA., sem pesquisa na internet ou IA generativa conectada. Posso explicar planos, cadastro, configuração e testes, além de informar data e horário. Você quer saber sobre algum desses assuntos?');
    }
    return { text: pieces.join('\n\n'), links, topic: found[0]?.id || context.topic };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { reply };
  else root.araSiteAssistant = { reply };
})(typeof window !== 'undefined' ? window : globalThis);

