# 工程CD　既存トーラス結び目テストの5秒対照

2026-12-17 07:07:37–07:09:05 JST、ギャラリアのWindowsローカルWORK。統括 `/root`、隔離試験 `/root/audit`、性能担当 `/root/verify` と重負荷枠を調整。Node.js 24.20.0、Vitest 3.2.7、1 worker、試験上限5,000 ms、外側35秒。main `5e5825e4ed5750812de3a210cd9ce3307b4b457c` の固定コピーで実行した。既定の試験設定と正本を維持し、候補は別ファイルに置いた。 [元の試験](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/src/knot.test.ts)

GitHubの再帰treeでmainの既存1,367パスが #83、#86、#87、#88、#89配布版、#89レビュー追加版で同一のblob・mode・種類であることを照合した。結び目テスト・計算・描画ジオメトリ、Vite設定、依存ロック、Pages workflowを含む。原票 `test-results/formula-phase6-audit/prior-existing-tree.json`。既存入力の同一性はローカル限定対照を結び付ける根拠となる。 [mainから#89実装版の比較](https://github.com/tetsujisugimori-coder/Math-Art-Lab/compare/5e5825e4ed5750812de3a210cd9ce3307b4b457c...86cfe5b080377b88316965f600e8945f26a629c3)

| 順 | 合成CPU負荷 | 実行 | 9件中のPASS | 網羅1件のケース実行時間 | 全体経過 | ホスト全体CPU平均 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 1 | なし、初回 | 原試験 | 8（対象TIMEOUT） | 8,851.2 ms | 14,865 ms | 20.4% |
| 2 | なし | 一括比較候補 | 9 | 143.6 ms | 6,015 ms | 16.1% |
| 3 | なし | 一括比較候補 | 9 | 165.8 ms | 5,902 ms | 18.5% |
| 4 | なし | 原試験 | 8（対象TIMEOUT） | 8,498.7 ms | 13,424 ms | 22.3% |
| 5 | CPU子2個 | 一括比較候補 | 9 | 152.2 ms | 5,700 ms | 32.9% |
| 6 | CPU子2個 | 原試験 | 8（対象TIMEOUT） | 8,427.5 ms | 13,878 ms | 33.4% |
| 7 | CPU子2個 | 原試験 | 8（対象TIMEOUT） | 8,753.2 ms | 14,156 ms | 32.1% |
| 8 | CPU子2個 | 一括比較候補 | 9 | 176.0 ms | 6,632 ms | 38.6% |

各試行は別出力と直列実行。負荷は2つの時間制限付きCPU処理で加えた。初回のキャッシュ状態とホスト全体のバックグラウンド処理は試行間で統制外。上限は個別テストに掛かる。同期処理が戻ってから失敗が報告されるため、原試験の記録時間には5秒超の値がある。外側35秒停止は0件。候補が今回の環境で4/4合格、原試験は4/4 TIMEOUT。第5次と第4次の試行間差の原因や過去の別の外側停止原因は **UNKNOWN**。

55個の互いに素な順序付き整数対、各ペア2回の生成、93,239点すべての座標を維持。点列型と長さ、`Object.is` による全軸の一致、有限性、2,304区間上限、同一のトーラス式と精度5の許容差を判定する。異常時は整数対・点番号・失敗項目を返す。既存アサーションに対し先頭・中間・末尾の座標ずれ、非有限値、符号付きゼロ、点数、区間上限、許容差境界を独立に反証し、対照3/3 PASS。他の8ケースの判定は原試験と同じ。

第2次の20秒診断はmain・#83とも9/9。第3次では#86が9/9・exit 0、mainは9/9表示後に外側35秒で停止、#83はケース結果の前に外側停止した。第4次の20秒診断v4では、実際のテストworkerについてアサーションスタック5,287/5,736標本、時間重み約8.800秒（91.1%）。同じ第4次の固定文書は先のv2診断を参照する。第5次の既定5秒・無注入では原試験2/2と候補2/2が9/9。今回の同一入力でも経過時間は試行条件により異なる。第4次の証拠と文書の時系列は第5次報告に保全した。 [第3次の時間上限対照](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/8b147127fb2e81826235f71095e6c75c176fae20/docs/formula-analysis-phase3/qualification.md)・[第4次固定文書](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce/docs/formula-analysis-phase4/qualification.md#L64)・[第5次時系列](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/86cfe5b080377b88316965f600e8945f26a629c3/docs/formula-analysis-phase5/timeout.md)

原票は `test-results/formula-phase6-audit/crossover.json`、増分 `crossover.ndjson`、試行ごとのVitest JSONとログ。候補評価は隔離範囲で **PASS**、既存既定回帰は今回の該当条件で **FAIL**、候補の本体採用・正式CIは **HOLD**。再現用の計算器と故障対照は [第5次の候補](../formula-analysis-phase5/knot-batch.mjs)・[故障対照](../formula-analysis-phase5/knot-batch-equivalence.test.mjs)。
