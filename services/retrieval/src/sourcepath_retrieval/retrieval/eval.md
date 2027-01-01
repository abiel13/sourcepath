dec 28th semantic search
Homepage Add expense
0.7630500197410583 e2e\ledger.spec.ts
0.7520120739936829 src\app\expenses\page.tsx
0.7515621781349182 src\components\expense-form.tsx
0.743497371673584 src\app\page.tsx
0.742223858833313 src\app\review\page.tsx
Expenses page Add expense
0.7687026858329773 src\app\expenses\page.tsx
0.7651883363723755 e2e\ledger.spec.ts
0.7591933012008667 src\app\page.tsx
0.7572082877159119 src\components\expense-workspace.tsx
0.7547436952590942 src\app\review\page.tsx

# Sourcepath Retrieval Evaluation

December 28, 2026

Target: `expense-workspace.tsx`, lines 61–80
(clicked Add expense button at line 74)

## Semantic Search vs Hybrid Search

| Click location       | Semantic rank | Hybrid rank |
| -------------------- | ------------: | ----------: |
| Homepage (/)         |  Not in top 5 |          #2 |
| Expenses (/expenses) |            #4 |          #2 |

| Metric | Semantic | Hybrid |
| ------ | -------: | -----: |
| Hit@1  |       0% |     0% |
| Hit@5  |      50% |   100% |

## What changed

- Keyword search for "Add expense" found the target at #1.
- Hybrid search combines keyword and semantic rankings using Reciprocal Rank Fusion (RRF).
- The exact button is now in the top five for both click locations.

## Remaining issue

The test file still ranks first in both cases.
Next: evaluate reranking to prioritize implementation code over test files for UI clicks.

Results are based on two evaluation cases, not a general benchmark.

## December 29 — Hybrid search + reranking

Applied a 0.5 score multiplier to `.spec.ts` and `.spec.tsx` results after reciprocal rank fusion and before sorting.

| Evaluation case            |      Semantic | Hybrid | Reranked |
| -------------------------- | ------------: | -----: | -------: |
| Homepage: Add expense      | Outside top 5 |     #2 |       #1 |
| Expenses page: Add expense |            #4 |     #2 |       #1 |
| Hit@1                      |            0% |     0% |     100% |
| Hit@5                      |           50% |   100% |     100% |

Target: `expense-workspace.tsx`, lines 61–80.

Both cases now rank the target file first. Verify the exact line range in the reranked output.

Limitation: only two evaluation cases. The test-file penalty is a heuristic and could hurt queries intentionally searching for tests. Validate on additional cases before making it the default.
