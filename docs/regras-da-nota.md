# Regras da nota (0–100)

Como o Analisador de PBIX calcula a nota, conforme o código atual de `analisador-pbix.html`. A nota é uma triagem de boas práticas: ela não garante que os números do relatório estejam corretos.

## Categorias

Cada achado pertence a uma de cinco categorias, e cada categoria recebe uma nota própria de 0 a 100:

1. Design do relatório
2. Desempenho
3. Power Query
4. Acessibilidade
5. Governança

## Penalidade por severidade

Cada achado tem uma severidade, com penalidade fixa (pesos padrão, ajustáveis na própria ferramenta, em “Configurações”):

| Severidade | Penalidade padrão |
|---|---|
| Crítico | 25 |
| Atenção | 12 |
| Sugestão | 6 |
| Info | 2 |

## Fórmula

- Nota da categoria = 100 − 1,6 × (soma das penalidades dos achados da categoria), limitada entre 0 e 100.
- Nota geral = média simples das cinco categorias (peso igual para todas), arredondada.

Exemplo: uma categoria com 1 achado crítico (25) e 1 de atenção (12) fica com 100 − 1,6 × 37 = 40,8.

## Faixas e veredito

| Nota geral | Rótulo |
|---|---|
| 85–100 | Excelente |
| 70–84 | Bom |
| 50–69 | Regular |
| 0–49 | Precisa de atenção |

Veredito de publicação, conforme o código:

- Se houver achado crítico **e** nota menor que 70: “Corrigir antes de publicar”.
- Senão, se houver achado crítico **ou** nota menor que 85: “Publicar com ressalvas”.
- Senão: “Apto à revisão final”.

## Limites que geram achados (padrões ajustáveis)

- Máximo de visuais por página: 20.
- Máximo de segmentações por página: 6.

Os demais critérios (quais verificações existem em cada categoria e a severidade de cada uma) estão no código-fonte, nas chamadas que registram os achados; este documento não lista um a um para não divergir do código. Pesos e limites podem ser alterados na ferramenta e ficam salvos no navegador de quem usa — portanto, notas de pessoas com configurações diferentes não são diretamente comparáveis.

## Limitação conhecida

Num `.pbix` comum, o modelo de dados (DataModel: DAX, relacionamentos, tipos) é comprimido e não é lido; a análise completa do modelo ocorre com `.pbit` ou projeto PBIP. Sem o modelo, categorias podem ficar sem achados por falta de acesso, e não por qualidade.
