# Regras da nota (0–100)

Como o Analisador de PBIX calcula a nota, conforme o código atual de `src/analisador-pbix.html`. A nota é uma triagem de boas práticas: ela não garante que os números do relatório estejam corretos.

## Categorias

Cada achado pertence a uma de cinco categorias, e cada categoria recebe uma nota própria de 0 a 100:

1. Design do relatório
2. Desempenho
3. Power Query
4. Acessibilidade
5. Organização do arquivo

## Penalidade por severidade

Cada achado tem uma severidade, com penalidade fixa (pesos padrão, ajustáveis na própria ferramenta, em “Configurações”):

| Severidade | Penalidade padrão |
|---|---|
| Crítico | 12 |
| Atenção | 6 |
| Sugestão | 2 |

## Fórmula

- **Nota geral** = 100 − (soma das penalidades de todos os achados), limitada entre 0 e 100.
- **Nota da categoria** = 100 − 3 × (soma das penalidades dos achados da categoria), limitada entre 0 e 100 e arredondada.

A própria tela da nota mostra esse argumento em "Por que esta nota?": a conta 100 − penalidades, o desconto por severidade e por categoria e os maiores descontos individuais. Como a nota geral soma os descontos de todas as categorias e cada barra mede só a sua categoria, a nota geral costuma ficar bem abaixo das barras quando há achados espalhados — é a fórmula, não erro de conta.

Exemplo real da demonstração sintética: 1 crítico (12) + 9 de atenção (9 × 6) + 3 sugestões (3 × 2) = 72 de penalidade, nota geral 28. A categoria Design, com 3 de atenção e 2 sugestões (22), fica com 100 − 3 × 22 = 64,8, exibida como 65.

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

## Regras DAX e de relacionamentos

Achados de modelo e de DAX com os pesos padrão acima (sem mudança de pesos nem da fórmula):

| Achado | Severidade | Quando dispara |
|---|---|---|
| Relacionamento bidirecional | Atenção (−6) | relacionamento com filtro nos dois sentidos (regra já existente) |
| Relacionamento muitos-para-muitos | Atenção (−6) | cardinalidade muitos-para-muitos declarada (regra já existente) |
| `CALCULATE` com filtro de tabela inteira | Sugestão (−2) | argumento de filtro do `CALCULATE` é a tabela inteira, em vez de coluna(s) específica(s) |
| Iterador sobre tabela inteira | Sugestão (−2) | `SUMX`, `AVERAGEX`, `COUNTX`, `MINX` ou `MAXX` percorrendo a tabela inteira sem filtro aparente; heurística conservadora, pensada para não acusar iterador já filtrado |
| Medida referenciando coluna de tabela sem relacionamento | Sugestão (−2) | a medida usa coluna de outra tabela e não há relacionamento entre ela e a tabela da medida; só dispara quando isso é afirmável a partir do modelo lido |

## CLI: mesma nota, cobertura declarada

A CLI (`cli/analisador.mjs`) aplica as mesmas regras da página, com os mesmos pesos padrão e a mesma fórmula. Como nem todo arquivo expõe tudo (por exemplo, um `.pbix` cujo DataModel não pôde ser lido), a CLI declara a cobertura da análise — o que foi lido e o que ficou de fora. A nota da CLI só é comparável à da página quando a cobertura é a mesma; com cobertura menor, faltam achados por falta de acesso, não por qualidade.

## "Como corrigir" e exportações

Cada achado traz uma orientação de "como corrigir" junto do problema apontado. As exportações incluem essa orientação por achado e a seção "Por que esta nota?", com a mesma conta exibida na tela (fórmula, penalidades por severidade e por categoria e maiores descontos). Exportar não muda a nota: é a mesma análise, no formato escolhido.

## Limitação conhecida

Num `.pbix` comum, o modelo de dados (DataModel) é comprimido; ele é descomprimido e lido no navegador (metadados, tamanhos VertiPaq e estatísticas agregadas). Se a leitura falhar ou passar dos tetos de segurança, a ferramenta avisa e as categorias podem ficar sem achados do modelo por falta de acesso, e não por qualidade.
