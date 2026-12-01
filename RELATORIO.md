# HomeBuilder — relatório do jogo

## Identificação e objetivo

**HomeBuilder** é um jogo digital educativo, single-player, para 1 jogador. A partida curta recomendada, usando uma planta pequena, leva aproximadamente 5–10 minutos. O objetivo é transformar um briefing em uma planta e uma obra que atendam aos requisitos do cliente dentro das restrições de orçamento e prazo.

## Recursos e regras

O jogo é executado no navegador. São necessários teclado e mouse; arquivos JSON são usados para transferir o briefing, a planta, a obra e a resposta do cliente entre as etapas.

1. O jogador registra ou sorteia um cliente, incluindo orçamento, prazo, cômodos, área e andares.
2. No Arquiteto, desenha a planta e acompanha a validação dos requisitos antes de exportá-la.
3. No Construtor, coleta materiais e constrói os elementos. Pode contratar até três ajudantes (cada um custa 2,5% do orçamento, tem mochila própria, caminha até o depósito e percorre a planta para construir automaticamente), negociar uma extensão única de prazo (25% do prazo original por 5% do orçamento) ou acelerar os próximos elementos (50% a mais no custo e metade do tempo).
4. O cliente importa a obra e verifica requisitos, área, andares, orçamento, prazo e conclusão. Pode aprovar quando todos os critérios são atendidos ou solicitar ajustes e exportar a resposta para a equipe.

**Conclusão:** a obra é aprovada quando todos os requisitos são atendidos, está completa e permanece dentro do orçamento e do prazo. Se houver pendências, o cliente solicita ajustes e a equipe pode iterar; recursos insuficientes também podem impedir a conclusão.

## Conteúdos e aprendizagem

- **MR-MPS-SW:** o fluxo briefing → planta → construção → validação representa, de forma didática e reduzida, um ciclo de processo: planejar, executar, acompanhar, verificar resultados e usar feedback em uma nova iteração. O jogo não implementa todos os processos, níveis ou práticas do modelo e não substitui uma avaliação MPS.
- **Engenharia de Requisitos (REQ):** as necessidades registradas no briefing tornam-se critérios verificáveis na planta e na entrega. Requisitos não atendidos ficam visíveis e impedem a aprovação, indicando risco de retrabalho.
- **Gerência de Projetos (GPR):** o jogador acompanha orçamento, prazo, materiais e progresso. Contratar ajudantes, acelerar a obra ou negociar uma extensão de prazo são decisões com custos e benefícios diferentes, permitindo observar impacto no plano.

O aprendizado ocorre pelas consequências: requisitos ausentes exigem ajustes; gastar recursos reduz a margem disponível; contratar ajudantes ou acelerar consome orçamento em troca de tempo; e a validação do cliente fecha ou reabre o ciclo. Mensagens nas telas explicam a relação entre as ações e os conceitos durante a partida. A mecânica central é planejamento e construção, não um quiz.

## Referências

- SOFTEX. **MPSBR — O que é o MPSBR?** https://mpsbr.softex.br/mpsbr/ (acesso em 30 nov. 2026).
- SOFTEX. **Modelos de referência — MPS-SW.** https://mpsbr.softex.br/modelos/ (acesso em 30 nov. 2026).
- **Enunciado da atividade:** jogo educativo baseado no MPS-BR, material fornecido na disciplina.
