# Estatísticas de CS2

A aplicação usa o torneio configurado no PostgreSQL e a API Cito. A chave `CITO_API_KEY` fica apenas no servidor. O identificador da página `/stats/matches/134017/…` não é o ID do encontro `/matches/…` usado pela Cito. A associação é feita pelo calendário do evento, equipas e jogadores inscritos. As classificações Cito e HLTV podem divergir.

Ao abrir Power View, o servidor consulta o calendário e processa até três encontros terminados pendentes após responder. Recarrega para ver as alterações. Para funcionar sem visitas, define `CRON_SECRET` com um valor aleatório longo e agenda no alojamento um GET a `/api/sync` com `Authorization: Bearer <CRON_SECRET>`. Durante os jogos recomenda-se um intervalo de 30 minutos, ajustado à quota da conta. Verifica `finished` e `updated` na resposta. Os pedidos incluem os mapas do encontro e as rondas de cada mapa. Sem detalhe completo, o servidor volta a tentar após seis horas. Falhas de rede têm um intervalo local de 15 minutos por jogo.

Os dez jogadores por mapa têm de corresponder ao plantel. Se os eventos estiverem bloqueados pelo plano ou a demo não existir, o site mantém as métricas disponíveis e apresenta — quando não pode avaliar o critério. Não há estimativa do tamanho do clutch a partir do total. O booster exige uma vitória contra dois ou mais adversários; a role clássica aceita qualquer clutch. As 12 roles de referência são simulações e não alteram as regras originais da Roman Imperium Cup X.

Em Admin → importação JSON de `match_stats`, é possível indicar `players[].roleMetrics.duels` e `maps[].players[].duels`. Cada objeto contém `wins` e, opcionalmente, `attempts`, listas de cinco inteiros pela ordem 1v1, 1v2, 1v3, 1v4, 1v5. Por exemplo, uma vitória em duas tentativas 1v3: `{"wins":[0,0,1,0,0],"attempts":[0,0,2,0,0]}`. Envia todas as linhas do jogo, incluindo mapas para a pontuação dos boosters. Dados da importação manual são protegidos contra atualização automática.

Os dois encontros de exemplo do seed são sintéticos, não resultados verificados. Não executar o seed numa base de produção com um torneio real. Para testar: `npx tsx --test src/lib/*.test.ts`.
