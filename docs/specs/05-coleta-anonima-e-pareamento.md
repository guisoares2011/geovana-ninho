# 05 · Coleta anônima e pareamento

O colaborador responde sem login e o Ninho não guarda nada que ligue a resposta a uma pessoa. O antes e o depois da mesma pessoa são juntados por um identificador aleatório do aparelho, que só serve dentro de um programa.

## Fluxo do link

1. A Geovana abre uma coleta. O backend gera um token de 10 caracteres com alfabeto sem ambíguos (`23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ`) e devolve o link `https://ninho.geovanagrassmann.com.br/r/<token>` e o QR code.
2. A pessoa abre o link. O front chama `GET /api/publico/c/:token` (spec 03) e mostra a abertura: nome da ação, "leva 1 minuto", o termo de consentimento e a caixa "Li e concordo".
3. Perguntas uma por tela (ou blocos curtos), com barra de progresso.
4. Envio para `POST /api/publico/c/:token/respostas`.
5. Tela de obrigado com a frase-assinatura ("Se honre, Se ame, Se cuide, Se priorize. Todos os dias.") e o próximo encontro do programa.

## Pareamento pelo aparelho

O Ninho só junta duas respostas quando o identificador bate entre o primeiro e o segundo formulário do mesmo programa. Sem match, cada resposta conta só na média do grupo.

1. No primeiro envio do programa, o navegador não tem identificador; o backend gera um UUID v4 e devolve.
2. O front guarda o valor em `localStorage` na chave `ninho:aparelho:<programaRef>`. Um programa nunca lê o identificador de outro, então não dá para cruzar empresas.
3. Nos envios seguintes do mesmo programa, o front só lê esse valor e manda junto. O front não decide nada.
4. O backend grava `hmac_sha256(uuid, programas.segredo_pareamento)` em `respostas.aparelho_hash`. O UUID puro nunca é gravado.
5. Se o mesmo hash aparece mais de uma vez na mesma coleta (aparelho dividido), todas essas respostas ficam fora do pareamento daquela coleta.
6. O termo de abertura avisa: "Este aparelho guarda um código aleatório para juntar suas respostas de antes e depois, sem saber quem você é."

Limites conhecidos e aceitos:

- Só pareia no mesmo navegador do mesmo aparelho.
- No Safari (iPhone), dados guardados por script são apagados após 7 dias sem a pessoa abrir o site. Pré e pós do mesmo encontro funcionam; diagnóstico → fechamento 30 dias depois pode perder o par.
- Não há código digitado de participante (decisão de 20/11/2026).
- IP e fingerprint de navegador não são usados.

## O que não é guardado

- Nome, e-mail, telefone, IP, user agent, geolocalização, cookies de rastreio.
- O horário exato do envio fica só no banco; painel e MCP mostram no máximo o dia.

## Abuso e envios repetidos

- Limite de 20 envios por hora por coleta e por IP, contado em memória ou numa tabela temporária com `sha256(ip + NINHO_IP_SALT + data)`, apagada a cada 24 h. O IP nunca é gravado em claro.
- Limite opcional de respostas por coleta (sugestão: lugares + 20%).
- Um aviso local de "você já respondeu esta coleta" (chave `ninho:respondida:<token>`), sem bloquear: o celular pode ser compartilhado.

## Consentimento

Texto padrão (editável em Configurações e por coleta):

> Suas respostas são anônimas. Não pedimos nome, e-mail nem telefone. Ninguém da empresa vê respostas individuais: os resultados aparecem somados, sempre com pelo menos 5 pessoas. Este aparelho guarda um código aleatório para juntar suas respostas de antes e depois, sem saber quem você é. Participar é voluntário e você pode parar a qualquer momento.

Para coletas que alimentarem estudo científico, o termo ganha um parágrafo específico aprovado com o CABSIN e o comitê de ética.

## Página pública (requisitos)

- Mobile-first, funciona a partir de 360 px, carrega em menos de 2 s em 4G.
- Escala 0–10 como botões grandes em pílula (≥ 44 px), em grade de 4 colunas.
- Coleta agendada ou fechada: mensagem gentil sem detalhes da empresa.
- Sem bibliotecas de analytics nem pixels de terceiros.
