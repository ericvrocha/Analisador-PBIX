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
| Crítico | 12 |
| Atenção | 6 |
| Sugestão | 2 |

## Fórmula

- **Nota geral** = 100 − (soma das penalidades de todos os achados), limitada entre 0 e 100.
- **Nota da categoria** = 100 − 1,6 × (soma das penalidades dos achados da categoria), limitada entre 0 e 100 e arredondada.

A própria tela da nota mostra esse argumento em "Por que esta nota?": a conta 100 − penalidades, o desconto por severidade e por categoria e os maiores descontos individuais. Como a nota geral soma os descontos de todas as categorias e cada barra mede só a sua categoria, a nota geral costuma ficar bem abaixo das barras quando há achados espalhados — é a fórmula, não erro de conta.

Exemplo real da demonstração sintética: 1 crítico (12) + 9 de atenção (9 × 6) + 3 sugestões (3 × 2) = 72 de penalidade, nota geral 28. A categoria Design, com 3 de atenção e 2 sugestões (22), fica com 100 − 1,6 × 22 = 64,8, exibida como 65.

## Faixas e veredito

| Nota geral | Rótulo |
|---|---|
| 85–100 | Excelente |
| 70–84 | Bom |
| 50–69 | Regular |
| 0–49 | Precisa de atenção |

O veredito exibido é “Corrigir antes de publicar”, “Publicar com ressalvas” ou “Apto à revisão final”, conforme a nota e a presença de achados críticos.

## Limites que geram achados (padrões ajustáveis)

- Máximo de visuais por página: 20.
- Máximo de segmentações por página: 6.
- Máximo de etapas por consulta do Power Query: 25.

Os demais critérios (quais verificações existem em cada categoria e a severidade de cada uma) estão no código-fonte, nas chamadas que registram os achados; este documento não lista um a um para não divergir do código. Pesos e limites podem ser alterados na ferramenta e ficam salvos no navegador de quem usa — portanto, notas de pessoas com configurações diferentes não são diretamente comparáveis.

## Achados VertiPaq (tamanhos e estatísticas)

Quando o `.pbix` traz DataModel legível, quatro achados de Desempenho usam os tamanhos e estatísticas agregadas decodificados (só agregados, sem valores de linha), com os pesos padrão acima:

| Achado | Severidade | Limiar |
|---|---|---|
| Coluna pesada sem uso detectável | Atenção (−6) | sem uso em visuais/medidas/relacionamentos e ≥ máx(1 MB, 5% das tabelas do modelo) |
| Tabela dominando o tamanho do modelo | Sugestão (−2) | ≥ 70% das tabelas do modelo e total ≥ 10 MB |
| Coluna de altíssima cardinalidade | Sugestão (−2) | distintos/linhas > 0,9, ≥ 10 mil linhas e ≥ 1 MB |
| Coluna majoritariamente nula | Sugestão (−2) | nulos/linhas > 0,5, ≥ 10 mil linhas e ≥ 1 MB |

## Limitação conhecida

Num `.pbix` comum, o modelo de dados (DataModel) é comprimido; ele é descomprimido e lido no navegador (metadados, tamanhos VertiPaq e estatísticas agregadas). Se a leitura falhar ou passar dos tetos de segurança, a ferramenta avisa e as categorias podem ficar sem achados do modelo por falta de acesso, e não por qualidade.
