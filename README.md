# HomeBuilder

📌 Guia de Colaboração do Projeto
Organização do Desenvolvimento

Para manter o projeto organizado e evitar conflitos entre os desenvolvedores, cada integrante deverá seguir algumas regras durante o desenvolvimento.

1. Criação de Branch

Cada desenvolvedor deverá criar uma branch com seu próprio nome para realizar suas alterações.

2. Escolha da Parte do Código

Após criar sua branch, cada desenvolvedor deverá escolher qual parte do código deseja desenvolver ou modificar.

É importante que cada integrante defina previamente sua área de atuação para evitar que duas pessoas trabalhem na mesma parte do código sem alinhamento.

3. Desenvolvimento
Cada desenvolvedor deverá realizar suas alterações exclusivamente em sua própria branch.
Evite modificar arquivos que não estejam relacionados à sua tarefa.
Faça commits frequentes, com mensagens claras sobre as alterações realizadas.
4. Envio das Alterações

Quando finalizar sua parte, o desenvolvedor deverá enviar as alterações para o GitHub:

bash
git add .
git commit -m "Descrição das alterações"
git push origin nome-do-desenvolvedor

5. Integração do Código

Após concluir o desenvolvimento, deverá ser aberto um Pull Request (PR) para que as alterações sejam revisadas e posteriormente integradas à branch principal (main).

⚠️ Regras Importantes
Cada desenvolvedor deve trabalhar em sua própria branch.
Cada branch deve possuir o nome do respectivo desenvolvedor.
Defina qual parte do código será trabalhada antes de começar.
Não faça alterações diretamente na branch main.
Mantenha o código organizado e documentado.
Comunique-se com a equipe para evitar conflitos e retrabalho.

Objetivo: manter o desenvolvimento organizado, facilitar a colaboração entre os integrantes e evitar conflitos durante a integração do código.

## Como executar e jogar

Instale as dependências na raiz do projeto e inicie o servidor de desenvolvimento:

```powershell
npm install
npm run dev
```

Abra o endereço exibido pelo Vite, normalmente `http://localhost:5173/`. Para gerar a versão de produção, use `npm run build`.

O [relatório do jogo](RELATORIO.md) resume objetivo, regras e relação com o MR-MPS-SW, REQ e GPR.

O fluxo do jogo é:

1. Edite o briefing ou gere um cliente aleatório e exporte o JSON.
2. Importe o briefing no Arquiteto, desenhe a planta e confira os requisitos de cômodos e área antes de exportar.
3. Importe a planta no Construtor e construa os elementos. É possível pedir uma única extensão de 25% do prazo por 5% do orçamento original ou acelerar os próximos elementos, pagando 50% a mais e reduzindo o tempo de construção pela metade.
4. Exporte a obra e importe o JSON em **Validação do cliente**. A aprovação só fica disponível quando a construção estiver completa e os requisitos, orçamento e prazo forem atendidos; caso contrário, solicite ajustes.
5. Exporte a resposta do cliente e importe-a no Construtor para consultar a decisão e as observações.
