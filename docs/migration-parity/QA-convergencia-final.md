# MesaFlow — validação de convergência

Base de implementação `54997f7`. Correções aplicadas em `fix/mesaflow-convergencia-qa`.

## Resultado

- Corrigidos o título de mesas e o nome padrão de garçom para novos bancos.
- Controles de configurações alinhados junto aos rótulos e cabeçalhos de mesas com quebra de linha.
- Asserções visuais ajustadas à posição aprovada da arte de atendimento.
- Eventos SSE do teste de cliente aguardam a atualização do React dentro de `act`.
- Build aprovado e 18 testes direcionados aprovados em execução sequencial, sem avisos de `act` na última rodada.

## Evidências e limites

O navegador gerou 80 capturas em 1440×900 e 390×844 com SQLite temporário. A inspeção das telas de mesas e configurações no celular confirmou o alinhamento e a ausência do corte observado. A comparação com o legado utilizou `public/` da revisão avaliada.

O login legado não permitiu comparar todas as abas autenticadas. Câmera e upload real permanecem sem validação manual. O nome de papéis já gravados em bancos existentes precisa ser verificado antes de uma eventual migração de dados.

## Capturas

- [Mesas no celular](evidence/convergencia/react-390x844-equipe-tables.png)
- [Configurações no celular](evidence/convergencia/react-390x844-equipe-settings.png)
- [Configurações no desktop](evidence/convergencia/react-1440x900-equipe-settings.png)
- [Modalidades no legado](evidence/convergencia/legacy-1440x900-service-modes.png)
- [Modalidades no React](evidence/convergencia/react-1440x900-service-modes.png)
- [Atendimento no legado](evidence/convergencia/legacy-1440x900-request-service.png)
- [Atendimento no React](evidence/convergencia/react-1440x900-request-service.png)
