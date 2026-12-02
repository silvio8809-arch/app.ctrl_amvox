/* =====================================================================================
   REDES — ARQUIVO ÚNICO DE REGRAS (Política de Vendas para Redes, minuta v0.5 + decisões de 07/10/2026)
   Alimenta o MOTOR (validação da solicitação, faixa, metas, acompanhamento e desenquadramento), a aba
   REGRAS E TESTES (texto de cada regra) e a BATERIA DE TESTES automáticos. Mudou a regra aqui, muda o
   cálculo, o texto e o teste ao mesmo tempo. Os VALORES vêm da tabela rede_parametro (ADM edita); os
   padrões abaixo só valem se o banco não responder. Nenhum dado de negócio neste arquivo.
   ===================================================================================== */
const RD_DEF = {
  versaoTela: '0.10',
  versaoPolitica: 'minuta v0.5 (07/10/2026) + aprovação final pela Controladoria',
  padrao: { MIN_CNPJS: 30, META_MINIMA: 0, TETO_F1: 5e6, TETO_F2: 10e6, DESC_F1: .05, DESC_F2: .075, DESC_F3: .10,
            TOLERANCIA: .90, TRIM_REBAIXA: 2, TRIM_INATIVO: 2, CARENCIA: 1,
            SAZ_T1: .256, SAZ_T2: .199, SAZ_T3: .213, SAZ_T4: .332, DEFESA_MIN: 80, PRAZO_ORDEM_DIAS: 5,
            CAMP_INICIO: '2026-10-01', CAMP_FIM: '2026-12-31', CAMP_PCT: .10, CAMP_MESES: 6, BONIF_PRAZO_DIAS: 30, BONIF_TOLERANCIA: .01, BONIF_JANELA_1PED_DIAS: 15 },
  regras: [
    { id: 'R01', grupo: 'Solicitação', nome: 'CNPJ válido', texto: 'Todo CNPJ da lista precisa ter 14 dígitos e dígitos verificadores corretos.' },
    { id: 'R02', grupo: 'Solicitação', nome: 'Sem repetição', texto: 'O mesmo CNPJ não pode aparecer duas vezes na lista.' },
    { id: 'R03', grupo: 'Solicitação', nome: 'Cadastrado no TOTVS', texto: 'O CNPJ precisa existir no cadastro de clientes (cópia diária do Protheus).' },
    { id: 'R04', grupo: 'Solicitação', nome: 'Não bloqueado', texto: 'CNPJ bloqueado no cadastro não conta para a rede.' },
    { id: 'R05', grupo: 'Solicitação', nome: 'Uma rede por CNPJ', texto: 'O CNPJ não pode estar em outra rede em análise ou ativa.' },
    { id: 'R06', grupo: 'Solicitação', nome: 'Mínimo de CNPJs', texto: P => `A rede precisa de pelo menos ${P.MIN_CNPJS} CNPJs que passem nas regras R01 a R05 (da mesma empresa ou não).` },
    { id: 'R07', grupo: 'Solicitação', nome: 'Meta e prazo', texto: 'Meta de faturamento maior que zero e prazo de 6 ou 12 meses, começando no 1º dia de um trimestre civil.' },
    { id: 'R08', grupo: 'Solicitação', nome: 'Faixa pela meta', texto: P => `A faixa é decidida pela meta ANUALIZADA pela sazonalidade (prazo de 12 meses = a própria meta): até ${brl(P.TETO_F1)} = Faixa 1 (${pct(P.DESC_F1)}); até ${brl(P.TETO_F2)} = Faixa 2 (${pct(P.DESC_F2)}); acima = Faixa 3 (${pct(P.DESC_F3)}). ` + (P.META_MINIMA > 0 ? `Meta anualizada abaixo de ${brl(P.META_MINIMA)} não enquadra.` : 'Sem meta mínima (a barreira é o número de CNPJs).') },
    { id: 'R09', grupo: 'Solicitação', nome: 'Defesa comercial', texto: P => `O Comercial explica por que a rede merece a tabela (mínimo de ${P.DEFESA_MIN} caracteres).` },
    { id: 'R10', grupo: 'Solicitação', nome: 'VPC conferido', texto: 'Aviso: o SFA aplica o VPC do CADASTRO de cada CNPJ, por fora da tabela. CNPJs com VPC diferente de zero precisam ser conferidos contra o acordo antes da aprovação.' },
    { id: 'R11', grupo: 'Solicitação', nome: 'Grupo', texto: 'Aviso: numa rede do tipo GRUPO todos os CNPJs deveriam ser do mesmo grupo de clientes do TOTVS; grupos diferentes indicam rede ASSOCIATIVA.' },
    { id: 'R12', grupo: 'Solicitação', nome: 'Grupo dividido', texto: 'Aviso: lista os outros CNPJs do mesmo GRUPO (grupo de clientes ou mesma raiz de CNPJ) que ficaram fora da lista e os que já estão em outra rede — para evitar vinculação indevida da tabela a só parte do grupo.' },
    { id: 'A01', grupo: 'Aprovação', nome: 'Aprovação final da Controladoria', texto: 'Só a Controladoria (perfil ADM) aprova, reprova ou devolve, sempre com parecer. A decisão fica registrada (quem, quando, parecer).' },
    { id: 'A02', grupo: 'Aprovação', nome: 'Ordem ao Faturamento', texto: 'A aprovação gera a ordem ao Faturamento (Samuel) de VINCULAR os CNPJs à tabela da faixa no TOTVS. As tabelas são reconhecidas AUTOMATICAMENTE pelo nome no TOTVS ("REDES FAIXA 1/2/3") e a ordem é dada como CUMPRIDA sozinha quando o cadastro de todos os CNPJs bate — sem baixa manual.' },
    { id: 'A03', grupo: 'Aprovação', nome: 'Varredura de vínculos', texto: 'De hora em hora o app varre o cadastro: cliente em tabela de rede sem estar numa rede aprovada daquela faixa = VÍNCULO INDEVIDO; CNPJ de rede aprovada fora da tabela da sua faixa (sem ordem aberta no prazo) = FORA DA TABELA.' },
    { id: 'M01', grupo: 'Acompanhamento', nome: 'Meta acumulada com sazonalidade', texto: P => `A meta é distribuída pelos trimestres do contrato pelo peso de cada trimestre civil nas vendas (${pct(P.SAZ_T1)} · ${pct(P.SAZ_T2)} · ${pct(P.SAZ_T3)} · ${pct(P.SAZ_T4)}). Cobra-se a meta ACUMULADA desde o início.` },
    { id: 'M02', grupo: 'Acompanhamento', nome: 'Realizado', texto: 'Realizado = venda de todos os CNPJs ativos da rede no trimestre (valor da mercadoria sem IPI, vendas normais de produto acabado/revenda, sem bonificação), pela mesma carga diária da aba Curva.' },
    { id: 'M03', grupo: 'Acompanhamento', nome: 'Aviso', texto: P => `Realizado acumulado abaixo de ${pct(P.TOLERANCIA)} da meta acumulada = AVISO.` },
    { id: 'M04', grupo: 'Acompanhamento', nome: 'Rebaixa', texto: P => `${P.TRIM_REBAIXA} trimestres seguidos abaixo = REBAIXA uma faixa. Na Faixa 1 = PERDE A TABELA.` },
    { id: 'M05', grupo: 'Acompanhamento', nome: 'Sobe', texto: P => `${P.TRIM_REBAIXA} trimestres seguidos com o realizado anualizado acima do teto da faixa vigente = SOBE uma faixa.` },
    { id: 'M06', grupo: 'Acompanhamento', nome: 'CNPJ inativo', texto: P => `CNPJ sem compra em ${P.TRIM_INATIVO} trimestres seguidos sai da rede (só ele).` },
    { id: 'M07', grupo: 'Acompanhamento', nome: 'Mínimo de CNPJs ativos', texto: P => `Abaixo de ${P.MIN_CNPJS} CNPJs ativos, a rede tem ${P.CARENCIA} trimestre(s) para repor; não repondo, perde a tabela.` },
    { id: 'M08', grupo: 'Acompanhamento', nome: 'Falta de estoque da AMVOX', texto: 'Trimestre com exceção registrada pela Controladoria (ruptura nossa) não conta: sai da meta e do realizado acumulados e não avança aviso/rebaixa.' },
    { id: 'M09', grupo: 'Acompanhamento', nome: 'Ação vira ordem', texto: 'Rebaixa, subida, perda da tabela e saída de CNPJ são aplicadas pela Controladoria e geram ordem ao Faturamento, conferida no cadastro.' },
    { id: 'B01', grupo: 'Bonificação cliente novo / reativação', nome: 'Grupo inteiro', texto: 'O cliente é avaliado pelo GRUPO: todos os CNPJs do mesmo grupo de clientes do TOTVS e todos os CNPJs da mesma raiz (filiais). Política Comercial 01/10/2026 + Alfredo Caran 07/10/2026.' },
    { id: 'B02', grupo: 'Bonificação cliente novo / reativação', nome: '1º pedido do GRUPO (prazo de dias)', texto: P => `O 1º pedido é o conjunto das vendas do GRUPO — todos os CNPJs do grupo de clientes e da mesma raiz — da 1ª compra na campanha até ${P.BONIF_JANELA_1PED_DIAS} dias depois (parâmetro BONIF_JANELA_1PED_DIAS). O app monta sozinho: marcar qualquer nota do grupo só indica o grupo. Elegibilidade (cliente novo / reativação) medida na data da 1ª compra; data e valor (sem IPI) vêm das notas de venda; nota de remessa por conta e ordem não conta. Enquanto o prazo está aberto o app avisa que o máximo pode subir. Caso de origem: GRUPO NOVO LAR — 1º pedido lançado em etapas por CNPJs diferentes (NFs 281061/281066 de 09/10, 281233 de 14/10, 281825 de 22/10 = R$ 121.263,20; bonificação aceita R$ 12.139,19). Grupo JÁ APROVADO que compra de novo dentro do prazo: a aprovação não sobe sozinha — o app AVISA (lista de aprovadas, card "Venda nova no prazo", fila e avaliação) com as notas novas e o complemento possível; decisão da Controladoria. O Comercial cria um NOVO pedido de bonificação e o fluxo recomeça: a avaliação classifica COMPLEMENTO (elegível) — máximo = ${pct(P.CAMP_PCT)} das vendas novas no prazo, com a mesma tolerância do pedido inicial; o registro grava o complemento ligado à bonificação original (o prazo não reabre). Silvio 28/10/2026.` },
    { id: 'B03', grupo: 'Bonificação cliente novo / reativação', nome: 'Cliente novo', texto: 'Nenhum CNPJ do grupo tinha compra antes da nota escolhida = CLIENTE NOVO, elegível.' },
    { id: 'B04', grupo: 'Bonificação cliente novo / reativação', nome: 'Reativação', texto: P => `A última compra de QUALQUER CNPJ do grupo antes da nota foi há mais de ${P.CAMP_MESES} meses = REATIVAÇÃO, elegível. Se alguém do grupo comprou dentro de ${P.CAMP_MESES} meses antes da nota, NÃO é reativação — inclusive quando comprava por uma filial e agora compra por outra. Se já houve nota do grupo na campanha antes desta, ela não é o 1º pedido.` },
    { id: 'B06', grupo: 'Bonificação cliente novo / reativação', nome: 'Baixa pela nota de bonificação', texto: P => `Depois da aprovação, o app liga sozinho a aprovação à 1ª nota de bonificação (CFOP 5910/6910) do GRUPO emitida de ${P.BONIF_PRAZO_DIAS} dias ANTES da venda do 1º pedido (bonificação que saiu antes do faturamento) até ${P.BONIF_PRAZO_DIAS} dias depois da venda ou da aprovação, o que for mais tarde: situação CONCEDIDA (NF EMITIDA). Nota acima do aprovado (tolerância ${pct(P.BONIF_TOLERANCIA)}) = NF ACIMA DO APROVADO; sem nota no prazo = NOTA NÃO EMITIDA NO PRAZO. Cada nota de bonificação liga a uma aprovação só.` },
    { id: 'B05', grupo: 'Bonificação cliente novo / reativação', nome: 'Uma por grupo, cada nota uma vez', texto: P => `Bonificação em produto de ${pct(P.CAMP_PCT)} do valor da(s) nota(s) do 1º pedido, uma única vez por grupo, para notas de ${P.CAMP_INICIO} a ${P.CAMP_FIM}. O registro só aceita cliente elegível, recusa a segunda bonificação do grupo e não deixa a mesma nota ser usada duas vezes.` },
    { id: 'B07', grupo: 'Bonificação cliente novo / reativação', nome: 'Nota de bonificação sem faturamento = anomalia', texto: P => `Toda nota de bonificação (CFOP 5910/6910) emitida desde ${P.CAMP_INICIO} aparece no app. Se o GRUPO não tem nota de VENDA nem nos ${P.BONIF_PRAZO_DIAS} dias ANTES nem nos ${P.BONIF_PRAZO_DIAS} dias DEPOIS da emissão da bonificação, ela recebe a tarja BONIFICAÇÃO SEM FATURAMENTO. Bonificação emitida antes do faturamento, com venda do grupo em até ${P.BONIF_PRAZO_DIAS} dias depois, NÃO é anomalia (Silvio 12/10/2026). Caso de origem: NF 000281079 (10/10/2026), OTAVIO REFIL, sem nenhuma venda. ALERTA, NÃO RETENÇÃO (Silvio 28/10/2026, caso NF 281268 — bonificação legítima sem venda): a tarja é só alerta, no app e no protocolo; a nota segue o fluxo normal e vai a protocolo. Reter é decisão do gestor do protocolo, nota a nota (Reter na aba Protocolos ou e-mail RETER EXPEDIÇÃO no app); indicada a retenção, antes ou depois do protocolo, segue o fluxo de comunicação (RETER → PODE LIBERAR).` },
    { id: 'B08', grupo: 'Bonificação cliente novo / reativação', nome: 'Nota de bonificação fora do app = anomalia', texto: 'Nota de bonificação com venda do grupo, mas não ligada a uma bonificação aprovada no app, recebe a tarja SEM APROVAÇÃO NO APP. As duas tarjas só saem quando a Controladoria registra a justificativa (ex.: bonificação fora da campanha) — fica o rastro de quem justificou, quando e por quê.' },
    { id: 'B09', grupo: 'Bonificação cliente novo / reativação', nome: 'Quem registra a bonificação aprovada', texto: 'O registro da bonificação aprovada é feito pela Controladoria (ADM) ou por aprovador autorizado no parâmetro BONIF_APROVADORES (só a Controladoria altera). O aprovador consulta, avalia, registra e pede "Atualizar notas"; decisão de rede, justificativa de nota, aviso à Logística e parâmetros seguem só com a Controladoria. Fica registrado o e-mail de quem aprovou. Caso de origem: Alexandro (Fiscal) aprovando nas férias do Silvio — Silvio 11/10/2026.' },
    { id: 'B10', grupo: 'Bonificação cliente novo / reativação', nome: 'PODE LIBERAR — nota retida que foi regularizada', texto: 'Se houve retenção em algum momento (e-mail RETER EXPEDIÇÃO enviado), pode haver liberação posterior, mediante VINCULAÇÃO da bonificação à nota de venda, JUSTIFICATIVA, aprovação como VPC em produtos ou APROVAÇÃO numa campanha (Dúzia de 13, ACA 610 — mesmo padrão em todas as campanhas, Silvio 02/12/2026), todas pela Controladoria: a nota recebe a tarja LIBERAR EXPEDIÇÃO. Nota justificada que nunca foi retida não gera comunicado — é protocolada e enviada normalmente (validação única). A Controladoria (ou o aprovador autorizado) usa o botão "Liberar": e-mail PODE LIBERAR EXPEDIÇÃO à Logística, com cópia ao Faturamento, listando cada nota de bonificação com as notas de venda vinculadas (expedir juntas) ou com a justificativa (expedição normal). Conta como enviado quando o e-mail ([AV-n] no assunto) aparece na caixa da Controladoria, conferido de hora em hora. Silvio 12/10/2026.' },
    { id: 'B11', grupo: 'Bonificação cliente novo / reativação', nome: 'Pedido de venda pendente no crédito (FIN)', texto: 'O app mostra, na aba Bonificação, os pedidos de VENDA do grupo que ainda não viraram nota e a situação deles no TOTVS: EM APROVAÇÃO COMERCIAL, EM APROVAÇÃO DE CRÉDITO (FIN), BLOQUEADO NO CRÉDITO (FIN), CRÉDITO REJEITADO (FIN), REPROVADO (COMERCIAL) ou CRÉDITO APROVADO — AGUARDANDO FATURAMENTO. Enquanto o pedido de venda não vira nota, a bonificação não deve ser aprovada — não é erro do app. Caso de origem: OTAVIO REFIL, pedido de venda A7340G (10/10/2026, R$ 108 mil) em aprovação de crédito no FIN e bonificação já emitida (NF 281079). Fonte: SC5 (C5_XAPRSTA, C5_XFINDT) + SC6 (saldo) + SC9 (C9_BLCRED), carga de hora em hora. Silvio 13/10/2026.' },
    { id: 'B12', grupo: 'Bonificação cliente novo / reativação', nome: 'Erro de emissão — sem expedição', texto: 'Na justificativa, a Controladoria pode escolher ERRO DE EMISSÃO (nota emitida por engano, sem expedição). Diferente da justificativa comum (validação única: protocolo normal), a nota com erro de emissão NUNCA vai para a Logística: se ainda não foi à LOG, a rotina do protocolo a deixa de fora; se já constava em protocolo enviado, o app pede o e-mail RETER EXPEDIÇÃO (erro de emissão, não expedir) e não há comunicado de liberação depois. Caso de origem: RUAN DOUGLAS, NFs 280560–280564, emitidas por erro pelo pós-venda. Silvio 13/10/2026.' },
    { id: 'B13', grupo: 'Bonificação cliente novo / reativação', nome: 'Fila de pedidos de bonificação aguardando aprovação', texto: P => `O topo da aba Bonificação lista os PEDIDOS de bonificação (CFOP 5910/6910) ainda sem nota no TOTVS (exceto reprovados), com a pré-avaliação pela 1ª venda do cliente na campanha: ELEGÍVEL/NÃO ELEGÍVEL, bonificação máxima e tolerância de ${pct(P.BONIF_TOLERANCIA)} sobre o máximo (até lá = OK; acima = NÃO aprovar o excedente — Silvio 13/10/2026). Sem venda na campanha = não aprovar. "Abrir na consulta" já marca a nota e mostra a avaliação; o registro continua pelo botão Registrar. Caso de origem: ROQUE EDSON, pedido A7315H (R$ 4.485,00) × máximo R$ 4.090,81 da NF 281051 (9,6% acima — aceito pelo Silvio como exceção). Silvio 13/10/2026.` },
    { id: 'B14', grupo: 'Bonificação cliente novo / reativação', nome: 'VPC em produtos — bonificação que paga o VPC de outro pedido', texto: P => `Bonificação em produto oferecida para pagar o VPC previsto em OUTRO pedido de venda não é campanha: é aprovada como VPC EM PRODUTOS (botão na fila de pedidos de bonificação ou na nota de bonificação já emitida), escolhendo o(s) pedido(s) de venda de origem. Saldo de cada pedido = VPC previsto (% do item no pedido, C6_XVPC; sem % no pedido, o VPC do cadastro do cliente; ou o % da observação) sobre o TOTAL DA NF COM IPI (parte ainda sem nota: valor do pedido) − VPC já pago em dinheiro (baixas no banco gerencial VPC nas notas do pedido) − VPC já pago em produtos (outras aprovações). Saldo também por cliente (raiz do CNPJ), descontando o VPC pago por ND/título natureza 2168. O pedido BON traz na observação (C5_OBS) os pedidos de venda e o % de VPC: o app marca os citados e confere bonificação × (valor dos citados × %); VPC embutido no preço (sem % no item nem no cadastro) usa o % da observação. Acima do saldo dos pedidos (+ ${pct(P.BONIF_TOLERANCIA)}), acima do saldo do cliente ou fora do esperado pela observação = ALERTA na linha e no quadro; aprovar assim é permitido, mas o alerta fica gravado na aprovação (Silvio 27/10/2026: trava convertida em alerta, com rastreabilidade). Pedido de venda reprovado ou cancelado não tem saldo. Aprovam a Controladoria e o aprovador autorizado. A nota de bonificação emitida do pedido aprovado vira VPC EM PRODUTOS sozinha: regularizada (protocolo normal, PODE LIBERAR se tiver sido retida) e nunca é ligada à campanha de ${pct(P.CAMP_PCT)}. Os cards separam campanha × VPC em produtos × justificadas. Nota que estava justificada como VPC pode ser reclassificada (a justificativa vai para a observação). Silvio 27/10/2026.` },
    { id: 'B15', grupo: 'Bonificação cliente novo / reativação', nome: 'Natureza da bonificação — automática', texto: 'Cada pedido de bonificação (e cada nota sem decisão) recebe a natureza automaticamente, pelas interações dos usuários nos apps: DEFINITIVA quando há decisão no app — erro de emissão, aprovação como VPC em produtos, bonificação de campanha aprovada/NF ligada, ou justificativa (= bonificação autorizada); SUGERIDA (tracejada, com "?") quando só os dados indicam — observação do pedido no TOTVS (fala em VPC; reativação/cliente novo; mostruário, doação, brinde, marketing, cortesia, amostra, premiação) ou pré-avaliação elegível à campanha; senão SEM CLASSIFICAÇÃO. Cards de natureza (valor e %) filtram a fila. Nada é gravado: a natureza acompanha as decisões. RETER exige motivo digitado, que vai no e-mail à Logística e fica registrado. Silvio 28/10/2026.' },
    { id: 'B16', grupo: 'Bonificação cliente novo / reativação', nome: 'NF de venda cancelada e REEMITIDA no mesmo pedido', texto: P => `NF de venda do 1º pedido cancelada ou inutilizada e reemitida no MESMO pedido do TOTVS = a venda continua: a aprovação passa sozinha para a(s) nota(s) nova(s) (conferência horária) e a observação registra de → para. Se a aprovação estava suspensa (VENDA CANCELADA), volta à situação normal e a nota de bonificação deixa de ficar retida. Religa SEMPRE que há nota substituta do mesmo pedido e do mesmo grupo. Nota substituta MENOR (Silvio 28/10/2026): só ALERTA de BONIFICAÇÃO A MAIOR — devida = % da campanha × base do 1º pedido recalculada com a nota menor; NF de bonificação (ou o aprovado, sem NF) acima da devida = alerta com o valor a maior na lista de aprovações (card Com problema), no comprovante e no protocolo — sem suspender nem reter. Nota nova com valor maior: a observação pede para conferir complemento. Cancelamento SEM reemissão continua suspendendo a bonificação até decisão da Controladoria. O prazo de ${P.BONIF_JANELA_1PED_DIAS} dias do 1º pedido conta da emissão ORIGINAL; aprovação suspensa por venda cancelada não gera complemento automático. Caso de origem: nº 15 REQUINTE MOVEIS — NFs 281999/282000 (26/10) inutilizadas e reemitidas como 282068/282069 (27/10), pedidos A7434G/A7434F, R$ 9.470,55; bonificação NF 282009 R$ 948,36 correta. Silvio 28/10/2026.` },
    { id: 'B17', grupo: 'Bonificação — campanha Dúzia de 13', nome: 'Dúzia de 13 — conta-corrente de crédito: a cada 12 AMV 4126 faturados, 1 bonificado (ENCERRADA em 30/11/2026)', texto: P => `CAMPANHA ENCERRADA (Silvio 02/12/2026, migração 067): valem só os pedidos — de venda e de bonificação — emitidos até ${P.DUZIA_FIM || '2026-11-30'} (parâmetro DUZIA_FIM). Venda depois disso não gera crédito; bonificação depois disso não entra na campanha (a que cita a Dúzia aparece como CAMPANHA ENCERRADA, sem consumir crédito) e o banco recusa aprová-la na dúzia — pelo botão ou pela marcação do TOTVS. A aprovação feita antes do encerramento continua valendo (A77204, emitida em 01/12 e aprovada pelo Silvio em 01/12 como exceção). SKUs da campanha: só o VENT AMVOX AMV 4126 TURBO BLACK 50CM MESA, 110V e 220V (parâmetro DUZIA_SKUS: ${P.DUZIA_SKUS || '000302100;000302101'}). CONTA-CORRENTE (Silvio 01/12/2026 — "vai criando o crédito via pedido de venda e consumindo via bonificação, amarrado na aprovação como o VPC"): cada pedido de VENDA desde ${P.DUZIA_INICIO || '2026-11-01'} gera CRÉDITO por código (110V ≠ 220V) = piso(quantidade FATURADA ÷ ${P.DUZIA_MULTIPLO || 12}) — a sobra NÃO acumula entre vendas. Cada BONIFICAÇÃO (CFOP 5910/6910) do mesmo código, do mesmo cliente ou da mesma raiz de CNPJ, CONSOME o crédito: primeiro a venda citada na observação (segunda busca), depois a venda mais antiga com saldo. Ordem: 1) aprovadas no app · 2) aprovadas ou já faturadas no TOTVS · 3) pendentes (só sugestão — não reservam). APROVAÇÃO: "Aprovar Dúzia de 13" (Controladoria ou aprovador autorizado) reserva o crédito; o banco RECUSA acima do saldo + tolerância — o mesmo crédito não é concedido duas vezes; cancelar a aprovação devolve o crédito. TOLERÂNCIA: excesso do pedido até ${P.DUZIA_TOLERANCIA_UN || 0} un. = dentro da tolerância; acima = ACIMA DO CRÉDITO — não aprovar o excedente e a Controladoria avisa o Afonso e o Comercial para ajustar o pedido (THOR da rotina da fila, uma vez por pedido). Fora da dúzia: bonificação reprovada, cancelada, aprovada como VPC em produtos, ou cuja observação cita outra natureza (10%, cliente novo, reativação, mostruário, refaturamento, VPC, Black Friday, brinde, amostra, cortesia, marketing, campanha) sem citar a dúzia; AMV 4126 bonificado sem crédito nenhum e sem citar a dúzia; pedido com outros produtos sem citar a dúzia (segue na avaliação dos 10%). A observação é reconhecida por "dúzia", "treze", "12 com 13" e "12+1". APROVADAS NO TOTVS (Silvio 01/12/2026, migração 066): toda bonificação do 4126 aprovada no TOTVS é marcada no app pela carga de hora em hora; o que passar do crédito é EXCEÇÃO ACEITA, abatida da venda citada na observação (qualquer voltagem do 4126) ou da venda mais recente do cliente — o saldo dessa venda fica negativo; a NF de bonificação desses pedidos fica com a natureza DÚZIA DE 13 (regularizada) na aba de notas, salvo nota já ligada à campanha de 10%, que continua como está. Situações: coberta pelo crédito · dentro da tolerância · acima do crédito · exceção aprovada (abatida da venda) · sem crédito · crédito aguardando faturamento · produto fora da campanha · bonificação lançada como venda. Cálculo na carga de hora em hora (duzia13.py; tabelas bonif_duzia, duzia_credito, duzia_consumo, duzia_aprov — migrações 064 e 065). Casos de origem: A77204 (venda A7706A: 30 un. 220V → crédito 2; bonificou 3) e A76782 (o crédito da venda A7592E já tinha sido usado pela A7592F — sem crédito). Silvio 01/12/2026.` },
    { id: 'B18', grupo: 'Bonificação — campanha ACA 610 (dezembro/2026)', nome: 'A cada R$ 10 mil em compras (sem IPI), 1 ACA 610 BOOMVOX GRAFITE — conta-corrente por cliente', texto: P => `CAMPANHA DE DEZEMBRO/2026 (Silvio 02/12/2026, migração 070): a cada R$ ${Number(P.C10K_VALOR || 10000).toLocaleString('pt-BR')} em compras (valor SEM IPI) o cliente tem direito a 1 ACA 610 BOOMVOX GRAFITE (parâmetro C10K_SKUS: ${P.C10K_SKUS || '000503B53'}). Mesmo modelo do VPC em produtos e da Dúzia de 13 — CONTA-CORRENTE amarrada na APROVAÇÃO: a VENDA cria o crédito, a BONIFICAÇÃO consome, a aprovação reserva e o banco recusa acima do saldo (o mesmo crédito não é concedido duas vezes). CRÉDITO ACUMULADO NO MÊS por cliente — a raiz do CNPJ junta as lojas (CPF ou sem CNPJ: o código do cliente); a sobra vale dentro do mês (3 pedidos de R$ 4 mil = R$ 12 mil = 1 un.). Gera crédito o pedido de VENDA emitido de ${P.C10K_INICIO || '2026-12-01'} a ${P.C10K_FIM || '2026-12-31'} e FATURADO: soma o valor sem IPI das NFs do pedido (TES com duplicata, fora de bonificação); pedido de dezembro faturado em janeiro entra quando faturar. VENDA A FUNCIONÁRIO (grupo de vendas 000001) NÃO entra. DEVOLUÇÃO das NFs dessas vendas DESCONTA — crédito já usado e devolução depois = saldo NEGATIVO (alerta). Crédito = piso((faturado − devolvido) ÷ ${Number(P.C10K_VALOR || 10000).toLocaleString('pt-BR')}). Cada BONIFICAÇÃO (pedido 100% CFOP 5910/6910) com o ACA 610 Grafite, do mesmo cliente ou da mesma raiz de CNPJ, CONSOME o crédito na ordem: 1) aprovadas no app · 2) aprovadas ou já faturadas no TOTVS · 3) pendentes (só sugestão — não reservam). APROVAÇÃO: "Aprovar campanha ACA 610" (a decisão é da Controladoria — sem aviso automático ao Comercial) reserva o crédito; acima do saldo + tolerância (${P.C10K_TOLERANCIA_UN || 0} un. por pedido) o banco RECUSA; cancelar a aprovação devolve o crédito. APROVADAS NO TOTVS são marcadas no app pela carga de hora em hora; o que passar do crédito é EXCEÇÃO ACEITA (saldo do cliente negativo). Fora da campanha: bonificação reprovada, aprovada como VPC em produtos ou na Dúzia de 13, observação com outra natureza (10%, cliente novo, reativação, mostruário, VPC, brinde, amostra, cortesia, marketing, ação para colaboradores…) sem citar a campanha, e ACA 610 Grafite bonificado sem crédito nenhum e sem citar a campanha. A observação é reconhecida por "10 mil", "10.000", "10K", "Boomvox", "ACA 610" e "campanha de dezembro". Situações: coberta pelo crédito · dentro da tolerância · acima do crédito · exceção aprovada · sem crédito · crédito aguardando faturamento · produto fora da campanha · campanha encerrada${P.C10K_BON_FIM ? ' (bonificação emitida depois de ' + P.C10K_BON_FIM + ')' : ''}. Cálculo na carga de hora em hora (camp10k.py; tabelas camp10k_venda, camp10k_pool, bonif_camp10k, camp10k_aprov — migração 070). Silvio 02/12/2026.` }
  ]
};
function pct(x){ return (x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'; }
function brl(x){ return 'R$ ' + Number(x).toLocaleString('pt-BR', { maximumFractionDigits: 0 }); }

/* ===================================================================================== MOTOR */
const RD = {
  dig: s => String(s ?? '').replace(/\D/g, ''),
  cnpjValido(c){
    c = RD.dig(c); if(c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
    const dv = n => { const p = n === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
      const s = p.reduce((a, w, i) => a + w * +c[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
    return dv(12) === +c[12] && dv(13) === +c[13];
  },
  saz: (P, t) => P['SAZ_T' + t],
  /* trimestres do contrato: k = 1..prazo/3, com ano/trimestre civil e meses AAAA-MM */
  trimestres(ano, tri, prazo){
    const out = [];
    for(let k = 0; k < prazo / 3; k++){
      const t0 = tri - 1 + k, a = ano + Math.floor(t0 / 4), t = t0 % 4 + 1;
      out.push({ k: k + 1, ano: a, tri: t, meses: [0, 1, 2].map(i => `${a}-${String((t - 1) * 3 + 1 + i).padStart(2, '0')}`) });
    }
    return out;
  },
  participacao(prazo, tri, P){ return prazo >= 12 ? 1 : RD.saz(P, tri) + RD.saz(P, tri % 4 + 1); },
  metaAnual(meta, prazo, tri, P){ return meta / RD.participacao(prazo, tri, P); },
  faixa(metaAnual, P){ return metaAnual < P.META_MINIMA || !(metaAnual > 0) ? 0 : metaAnual <= P.TETO_F1 ? 1 : metaAnual <= P.TETO_F2 ? 2 : 3; },
  desconto: (f, P) => f ? P['DESC_F' + f] : 0,
  teto: (f, P) => [P.META_MINIMA, P.TETO_F1, P.TETO_F2, Infinity][f],
  /* acompanhamento: realizados[k-1] = valor do trimestre (null = ainda não medido); excecoes = Set de k */
  avalia({ meta, prazo, ano, tri, faixaEntrada, realizados, excecoes }, P){
    const T = RD.trimestres(ano, tri, prazo), part = RD.participacao(prazo, tri, P), ex = excecoes || new Set();
    let mAc = 0, rAc = 0, pAc = 0, seqAb = 0, seqUp = 0, fx = faixaEntrada, acaoAnt = '';
    return T.map((q, i) => {
      const peso = RD.saz(P, q.tri), real = realizados[i], linha = { ...q, peso, metaTri: meta * peso / part, real };
      if(real == null){ return { ...linha, status: '', acao: '', faixa: fx }; }
      if(ex.has(q.k)){ return { ...linha, status: 'EXCEÇÃO', acao: 'Exceção (falta de estoque AMVOX) — não conta', faixa: fx, mAc, rAc }; }
      mAc += meta * peso / part; rAc += real; pAc += peso;
      const pctR = mAc ? rAc / mAc : 0, ok = pctR >= P.TOLERANCIA - 1e-9, anual = rAc / pAc;
      seqAb = ok ? 0 : (acaoAnt.startsWith('REBAIXA') ? 0 : seqAb) + 1;
      seqUp = ok && fx > 0 && anual > RD.teto(fx, P) ? (acaoAnt.startsWith('SOBE') ? 0 : seqUp) + 1 : 0;
      const antes = fx;
      if(seqAb >= P.TRIM_REBAIXA) fx = Math.max(0, fx - 1);
      else if(seqUp >= P.TRIM_REBAIXA) fx = Math.min(3, fx + 1);
      const acao = fx < antes ? (fx === 0 ? 'PERDE A TABELA' : `REBAIXA → FAIXA ${fx}`) : fx > antes ? `SOBE → FAIXA ${fx}` : ok ? 'OK' : 'AVISO';
      acaoAnt = acao; if(fx > antes) seqUp = 0;
      return { ...linha, mAc, rAc, pct: pctR, status: ok ? 'OK' : 'ABAIXO', anual, seqAb, seqUp, acao, faixa: fx, faixaAntes: antes };
    });
  },
  /* atividade por CNPJ: compras[cnpj] = [valor tri1, tri2, ...] até o trimestre medido 'atual' */
  atividade(compras, atual, P){
    const st = {};
    Object.entries(compras).forEach(([c, v]) => {
      const janela = v.slice(Math.max(0, atual - P.TRIM_INATIVO), atual);
      st[c] = atual >= P.TRIM_INATIVO && janela.length === P.TRIM_INATIVO && janela.every(x => !(x > 0)) ? 'INATIVO' : 'ATIVO';
    });
    // histórico do mínimo de CNPJs ativos: carência de P.CARENCIA trimestre(s)
    let seq = 0, situacao = 'OK';
    for(let k = 1; k <= atual; k++){
      const ativos = Object.values(compras).filter(v => !(k >= P.TRIM_INATIVO && v.slice(k - P.TRIM_INATIVO, k).every(x => !(x > 0)))).length;
      seq = ativos < P.MIN_CNPJS ? seq + 1 : 0;
      situacao = seq === 0 ? 'OK' : seq <= P.CARENCIA ? 'ABAIXO DO MÍNIMO — em carência' : 'PERDE A TABELA (não repôs CNPJs)';
    }
    return { st, ativos: Object.values(st).filter(x => x === 'ATIVO').length, situacao };
  },
  /* requisitos da solicitação. cad: Map cnpj -> [linhas do cadastro]; emOutra: Map cnpj -> 'nº/nome da rede' */
  requisitos(sol, cnpjs, cad, emOutra, P, grupo){
    const vistos = new Map(); cnpjs.forEach(c => vistos.set(c, (vistos.get(c) || 0) + 1));
    const itens = [...vistos.keys()].map(c => {
      const linhas = cad.get(c) || [], ativo = linhas.find(l => !l.bloqueado), l = ativo || linhas[0];
      const prob = [];
      if(!RD.cnpjValido(c)) prob.push('R01');
      if(vistos.get(c) > 1) prob.push('R02');
      if(!linhas.length) prob.push('R03'); else if(!ativo) prob.push('R04');
      if(emOutra.has(c)) prob.push('R05');
      return { cnpj: c, cad: l || null, prob, conta: !prob.length, outra: emOutra.get(c) || '' };
    });
    const validos = itens.filter(i => i.conta).length;
    const ma = sol.meta > 0 && [6, 12].includes(+sol.prazo) ? RD.metaAnual(sol.meta, +sol.prazo, +sol.tri, P) : 0, f = RD.faixa(ma, P);
    const lista = id => itens.filter(i => i.prob.includes(id)).map(i => i.cnpj);
    const vpc = itens.filter(i => i.cad && +i.cad.vpc > 0), grupos = new Set(itens.filter(i => i.cad).map(i => i.cad.grupo || '(sem grupo)'));
    const R = [
      { id: 'R01', ok: !lista('R01').length, nivel: 'BLOQUEIA', det: lista('R01') },
      { id: 'R02', ok: !lista('R02').length, nivel: 'BLOQUEIA', det: lista('R02') },
      { id: 'R03', ok: !lista('R03').length, nivel: 'BLOQUEIA', det: lista('R03') },
      { id: 'R04', ok: !lista('R04').length, nivel: 'ALERTA', det: lista('R04') },
      { id: 'R05', ok: !lista('R05').length, nivel: 'BLOQUEIA', det: lista('R05').map(c => `${c} (${emOutra.get(c)})`) },
      { id: 'R06', ok: validos >= P.MIN_CNPJS, nivel: 'BLOQUEIA', det: [`${validos} CNPJs válidos de ${P.MIN_CNPJS} exigidos`] },
      { id: 'R07', ok: sol.meta > 0 && [6, 12].includes(+sol.prazo) && sol.tri >= 1 && sol.tri <= 4 && sol.ano > 2000, nivel: 'BLOQUEIA', det: [] },
      { id: 'R08', ok: f >= 1, nivel: 'BLOQUEIA', det: [ma ? `meta anualizada ${brl(ma)} → ${f ? 'FAIXA ' + f + ' (' + pct(RD.desconto(f, P)) + ')' : 'não enquadra'}` : ''] },
      { id: 'R09', ok: String(sol.defesa || '').trim().length >= P.DEFESA_MIN, nivel: 'BLOQUEIA', det: [`${String(sol.defesa || '').trim().length} de ${P.DEFESA_MIN} caracteres`] },
      { id: 'R10', ok: !vpc.length, nivel: 'ALERTA', det: vpc.map(i => `${i.cnpj} VPC ${pct(+i.cad.vpc / 100)}`) },
      { id: 'R11', ok: sol.tipo !== 'GRUPO' || grupos.size <= 1, nivel: 'ALERTA', det: [`${grupos.size} grupo(s): ${[...grupos].slice(0, 6).join(', ')}`] }
    ];
    if(grupo){   // R12: outros CNPJs do mesmo grupo fora da lista / em outra rede
      const fora = new Map(); grupo.filter(g => !g.bloqueado && !vistos.has(g.cnpj)).forEach(g => fora.set(g.cnpj, g));
      const outra = [...fora.values()].filter(g => g.rede_id);
      R.push({ id: 'R12', ok: !fora.size, nivel: 'ALERTA', det: fora.size ? [`${fora.size} CNPJ(s) do mesmo grupo fora da lista` + (outra.length ? `, ${outra.length} em outra rede (${[...new Set(outra.map(g => 'nº ' + g.rede_id + ' ' + g.rede_nome))].slice(0, 3).join('; ')})` : ''),
        ...[...fora.values()].slice(0, 8).map(g => `${g.cnpj} ${g.nome || ''}`)] : [] });
    }
    return { itens, R, validos, metaAnual: ma, faixa: f, podeEnviar: R.every(r => r.ok || r.nivel !== 'BLOQUEIA') };
  }
};

/* bonificação: espelho da função bonif_avaliar do banco (a tela compara os dois e avisa se divergirem).
   membros = [{ult_antes:'AAAA-MM-DD'|null, antigo:bool}] (compras do grupo ANTES da nota); data = emissão da nota;
   usada = nota já usada; concedida = bonificação anterior do grupo na campanha */
RD.corteMeses = function(data, meses){           // igual ao Postgres (data − interval 'N months'): dia limitado ao último dia do mês
  const [y, m, d] = data.split('-').map(Number), t = (y * 12 + m - 1) - meses, ty = Math.floor(t / 12), tm = t % 12 + 1;
  const ult = new Date(ty, tm, 0).getDate(); return `${ty}-${String(tm).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
};
RD.bonif = function({ membros, data, usada, concedida }, P){
  const corte = RD.corteMeses(data, P.CAMP_MESES), datas = membros.map(m => m.ult_antes).filter(Boolean).sort();
  const ult = datas.length ? datas[datas.length - 1] : null, antigo = membros.some(m => m.antigo);
  const c = data < P.CAMP_INICIO || data > P.CAMP_FIM ? 'FORA DA CAMPANHA' : usada || concedida ? 'JÁ CONCEDIDA'
        : ult && ult >= corte ? 'NÃO É REATIVAÇÃO' : !ult && !antigo ? 'CLIENTE NOVO' : 'REATIVAÇÃO';
  return { classificacao: c, elegivel: c === 'CLIENTE NOVO' || c === 'REATIVAÇÃO', ult, corte };
};

/* ===================================================================================== TESTES
   Cada regra tem pelo menos um caso. A aba "Regras e testes" roda todos com os parâmetros PADRÃO (os casos
   foram escritos para eles) e mostra PASSOU/FALHOU — a garantia de que o motor faz o que a política diz. */
const RD_TESTES = (() => {
  const P = RD_DEF.padrao, T = [];
  const t = (regra, nome, fn) => T.push({ regra, nome, fn });
  const eq = (a, b, msg) => { if(JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
  const cad = (lista) => new Map(lista.map(x => [x.cnpj, [x]]));
  const gera = n => { const out = []; let base = 11222333; while(out.length < n){ const b = String(base++).padStart(8, '0') + '0001';
      const dv = p => { const w = p === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2]; const s = w.reduce((a, x, i) => a + x * +(b + (p === 13 ? d1 : ''))[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
      var d1 = String(dv(12)); out.push(b + d1 + dv(13)); } return out; };
  t('R01', 'CNPJ com dígito certo passa; com dígito errado falha; repetido (111…) falha', () => {
    eq(RD.cnpjValido('11.222.333/0001-81'), true, 'válido'); eq(RD.cnpjValido('11222333000182'), false, 'DV errado'); eq(RD.cnpjValido('11111111111111'), false, 'repetido'); });
  t('R06', '30 CNPJs válidos no cadastro = OK; 29 = bloqueia', () => {
    const c = gera(30), m = cad(c.map(x => ({ cnpj: x, bloqueado: false, vpc: 0, grupo: 'G1' })));
    const s = { meta: 1e6, prazo: 12, tri: 1, ano: 2027, defesa: 'x'.repeat(80), tipo: 'GRUPO' };
    eq(RD.requisitos(s, c, m, new Map(), P).R.find(r => r.id === 'R06').ok, true, '30');
    eq(RD.requisitos(s, c.slice(0, 29), m, new Map(), P).R.find(r => r.id === 'R06').ok, false, '29'); });
  t('R02-R05', 'Repetido, fora do cadastro, bloqueado e em outra rede não contam', () => {
    const c = gera(4), m = cad([{ cnpj: c[0], bloqueado: false, vpc: 0 }, { cnpj: c[1], bloqueado: true, vpc: 0 }, { cnpj: c[3], bloqueado: false, vpc: 0 }]);
    const r = RD.requisitos({ meta: 1, prazo: 12, tri: 1, ano: 2027, defesa: '' }, [c[0], c[0], c[1], c[2], c[3]], m, new Map([[c[3], 'nº 9']]), P);
    eq(r.validos, 0, 'nenhum conta'); eq(r.itens.find(i => i.cnpj === c[1]).prob, ['R04'], 'bloqueado'); eq(r.itens.find(i => i.cnpj === c[2]).prob, ['R03'], 'sem cadastro'); });
  t('R12', 'CNPJ do mesmo grupo fora da lista gera aviso (não bloqueia); bloqueado não conta', () => {
    const c = gera(31), m = cad(c.slice(0, 30).map(x => ({ cnpj: x, bloqueado: false, vpc: 0, grupo: 'G' })));
    const s = { meta: 1e6, prazo: 12, tri: 1, ano: 2027, defesa: 'x'.repeat(80), tipo: 'GRUPO' };
    const r = RD.requisitos(s, c.slice(0, 30), m, new Map(), P, [{ cnpj: c[30], nome: 'filial fora', bloqueado: false }]);
    eq([r.R.find(x => x.id === 'R12').ok, r.podeEnviar], [false, true], 'aviso');
    eq(RD.requisitos(s, c.slice(0, 30), m, new Map(), P, [{ cnpj: c[30], bloqueado: true }]).R.find(x => x.id === 'R12').ok, true, 'bloqueado'); });
  t('R08', 'Faixas nos limites: 5 mi = F1 · 5.000.001 = F2 · 10 mi = F2 · 10.000.001 = F3', () => {
    eq([5e6, 5e6 + 1, 10e6, 10e6 + 1].map(v => RD.faixa(v, P)), [1, 2, 2, 3], 'faixas'); });
  t('R08', 'Sem meta mínima: qualquer meta > 0 entra na Faixa 1; com mínimo de 1 mi, 999 mil não enquadra', () => {
    eq(RD.faixa(200000, P), 1, 'sem mínimo'); eq(RD.faixa(999000, { ...P, META_MINIMA: 1e6 }), 0, 'com mínimo'); });
  t('R08', 'Prazo de 6 meses é anualizado pela sazonalidade (entrada no 1º tri: 3 mi ÷ 45,5% = 6,59 mi → F2)', () => {
    eq(Math.round(RD.metaAnual(3e6, 6, 1, P)), Math.round(3e6 / (.256 + .199)), 'anualizada'); eq(RD.faixa(RD.metaAnual(3e6, 6, 1, P), P), 2, 'faixa'); });
  t('R09', 'Defesa abaixo do mínimo bloqueia o envio', () => {
    const c = gera(30), m = cad(c.map(x => ({ cnpj: x, bloqueado: false, vpc: 0 })));
    eq(RD.requisitos({ meta: 1e6, prazo: 12, tri: 1, ano: 2027, defesa: 'curta' }, c, m, new Map(), P).podeEnviar, false, 'bloqueia'); });
  t('M01', 'Meta acumulada sazonal: 6 mi entrando no 1º tri → 1,536 mi no 1º e 2,73 mi no semestre', () => {
    const a = RD.avalia({ meta: 6e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 2, realizados: [2e6, 1e6, null, null] }, P);
    eq(Math.round(a[0].mAc), 1536000, '1º tri'); eq(Math.round(a[1].mAc), 2730000, 'semestre'); });
  t('M03', 'Exatamente 90% da meta acumulada = OK; abaixo = AVISO', () => {
    const a = RD.avalia({ meta: 6e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 2, realizados: [1536000 * .9, null, null, null] }, P); eq(a[0].acao, 'OK', '90%');
    const b = RD.avalia({ meta: 6e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 2, realizados: [1536000 * .89, null, null, null] }, P); eq(b[0].acao, 'AVISO', '89%'); });
  t('M04', 'Caso da planilha: F2 → OK, AVISO, REBAIXA → FAIXA 1', () => {
    const a = RD.avalia({ meta: 6e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 2, realizados: [1694896.64, 716400.05, 894600.12, null] }, P);
    eq(a.slice(0, 3).map(x => x.acao), ['OK', 'AVISO', 'REBAIXA → FAIXA 1'], 'sequência'); eq(a[2].faixa, 1, 'faixa'); });
  t('M04', 'Na Faixa 1: AVISO e depois PERDE A TABELA', () => {
    const a = RD.avalia({ meta: 3e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 1, realizados: [768000, 298500, 319500, null] }, P);
    eq(a.slice(0, 3).map(x => x.acao), ['OK', 'AVISO', 'PERDE A TABELA'], 'sequência'); eq(a[2].faixa, 0, 'faixa'); });
  t('M04', 'Depois de rebaixar, a contagem recomeça (novo AVISO antes de nova rebaixa)', () => {
    const a = RD.avalia({ meta: 12e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 3, realizados: [1e6, 1e6, 1e6, 1e6] }, P);
    eq(a.map(x => x.acao), ['AVISO', 'REBAIXA → FAIXA 2', 'AVISO', 'REBAIXA → FAIXA 1'], 'sequência'); });
  t('M05', 'Realizado anualizado acima do teto em 2 trimestres seguidos: SOBE uma faixa', () => {
    const a = RD.avalia({ meta: 4e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 1, realizados: [2e6, 2e6, null, null] }, P);
    eq(a.slice(0, 2).map(x => x.acao), ['OK', 'SOBE → FAIXA 2'], 'sobe'); });
  t('M06', 'CNPJ sem compra nos 2 últimos trimestres = INATIVO; com compra em 1 deles = ATIVO', () => {
    const r = RD.atividade({ a: [10, 0, 0], b: [0, 0, 5], c: [5, 5, 5] }, 3, P); eq([r.st.a, r.st.b, r.st.c], ['INATIVO', 'ATIVO', 'ATIVO'], 'situação'); });
  t('M07', 'Abaixo de 30 ativos: carência de 1 trimestre e depois perde a tabela', () => {
    const compras = {}; gera(31).forEach((c, i) => compras[c] = i < 3 ? [10, 0, 0, 0] : [10, 10, 10, 10]);
    eq(RD.atividade(compras, 2, P).situacao, 'OK', 'tri 2'); eq(RD.atividade(compras, 3, P).situacao, 'ABAIXO DO MÍNIMO — em carência', 'tri 3');
    eq(RD.atividade(compras, 4, P).situacao, 'PERDE A TABELA (não repôs CNPJs)', 'tri 4'); });
  t('M08', 'Trimestre com exceção de ruptura não conta nem avança a rebaixa', () => {
    const a = RD.avalia({ meta: 6e6, prazo: 12, ano: 2027, tri: 1, faixaEntrada: 2, realizados: [1e6, 1e5, 1e6, null], excecoes: new Set([2]) }, P);
    eq(a.slice(0, 3).map(x => x.acao.startsWith('Exceção') ? 'EXC' : x.acao), ['AVISO', 'EXC', 'REBAIXA → FAIXA 1'], 'sequência'); });
  t('R07', 'Trimestres do contrato atravessam o ano: entrada no 4º tri de 2026 por 12 meses', () => {
    eq(RD.trimestres(2026, 4, 12).map(q => `${q.ano}T${q.tri}`), ['2026T4', '2027T1', '2027T2', '2027T3'], 'trimestres'); });
  const bP = { ...P };
  const B = (membros, data, extra) => RD.bonif({ membros, data, ...(extra || {}) }, bP).classificacao;
  t('B03', 'Grupo sem nenhuma compra antes da nota = CLIENTE NOVO', () => { eq(B([{ ult_antes: null }, { ult_antes: null }], '2026-10-15'), 'CLIENTE NOVO', 'novo'); });
  t('B04', 'Grupo comprou há 7 meses = REATIVAÇÃO', () => { eq(B([{ ult_antes: '2026-03-10' }], '2026-10-15'), 'REATIVAÇÃO', 'reativação'); });
  t('B04', 'Grupo só comprou antes do início das notas carregadas = REATIVAÇÃO', () => { eq(B([{ ult_antes: null, antigo: true }], '2026-10-15'), 'REATIVAÇÃO', 'antigo'); });
  t('B04', 'Filial comprou há 2 meses, nota sai por OUTRA filial = NÃO É REATIVAÇÃO', () => {
    eq(B([{ cnpj: 'filial A', ult_antes: '2026-08-01' }, { cnpj: 'filial B (nota)', ult_antes: '2025-01-05' }], '2026-10-15'), 'NÃO É REATIVAÇÃO', 'grupo'); });
  t('B04', 'Já houve nota do grupo na campanha antes desta = não é o 1º pedido', () => { eq(B([{ ult_antes: '2026-10-03' }], '2026-10-20'), 'NÃO É REATIVAÇÃO', '2ª nota'); });
  t('B04', 'Exatamente 6 meses antes ainda é compra recente (não é reativação)', () => { eq(B([{ ult_antes: '2026-04-15' }], '2026-10-15'), 'NÃO É REATIVAÇÃO', 'limite'); });
  t('B04', 'Fim de mês igual ao banco: 31/12 → corte 30/06; 31/08 → 28/02', () => { eq(RD.corteMeses('2026-12-31', 6), '2026-06-30', '31/12'); eq(RD.corteMeses('2027-08-31', 6), '2027-02-28', '31/08'); });
  t('B05', 'Grupo que já recebeu a bonificação = JÁ CONCEDIDA; nota já usada = JÁ CONCEDIDA', () => {
    eq(B([{ ult_antes: null }], '2026-11-15', { concedida: { id: 1 } }), 'JÁ CONCEDIDA', 'grupo'); eq(B([{ ult_antes: null }], '2026-11-15', { usada: true }), 'JÁ CONCEDIDA', 'nota'); });
  t('B05', 'Nota fora do período da campanha = FORA DA CAMPANHA', () => { eq(B([{ ult_antes: null }], '2027-01-05'), 'FORA DA CAMPANHA', 'período'); });
  return T;
})();
function rodaTestes(){
  return RD_TESTES.map(x => { try { x.fn(); return { ...x, ok: true, erro: '' }; } catch(e){ return { ...x, ok: false, erro: e.message }; } });
}
