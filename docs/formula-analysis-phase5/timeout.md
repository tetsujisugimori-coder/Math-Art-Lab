# 工程BN　既存トーラス結び目TIMEOUTの再検証

2026-12-17 JST、ギャラリア／Codex ローカルWORK。Node.js 24.20.0、Vitest 3.2.7、1 worker、テスト上限5秒、外側35秒。既存main `5e5825e4ed5750812de3a210cd9ce3307b4b457c` のコピーを専用作業域に置いた。元の試験ソース・正式条件は読み取り専用で扱った。

## 第4次報告と固定文書の時系列

| 時刻（2026-12-16 JST） | 確認した記録 |
| --- | --- |
| 00:16:06–00:16:21 | v2の20秒枠対照。対象1件は8.955秒でPASS。記録された2プロファイルはCLI待機と起動時診断。テストworkerの内訳は未観測。 |
| 00:20:38.329–00:20:53.151 | v4の別試行。隔離コピーのVitest計測設定からV8 Inspectorを対象worker内で起動し、20秒の対照で1/1 PASS・exit 0。ケース内計測9.658秒。 |
| 00:21:06 | 第4次HEAD `f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce` のGit author/committerタイムスタンプ。固定 `qualification.md` はv2まで。blob `1cc5ab000868768485854bee5b5abaf98d08ba0d`、11,283 B。GitHubの実バイトからblob IDを確認。 |
| 00:21:21.111 | ローカルの `qualification.md` にはv4の追補があり、今回読み取り時の最終更新時刻はこの値。固定版とバイトが異なる。 |
| 00:21:48／00:30:47 | #88のDraft作成時刻と、#82の第4次提出報告の投稿時刻。約91.1%は提出報告に記載されたv4の結果。 |

v4の原票から5,736標本を再集計した。アサーションライブラリーがスタックにあるものは5,287標本、時刻差で重み付けすると8.799946秒相当で約91.1%。固定文書の「テストworker内の処理は未観測」はv2の記述。原票・試行・固定文書の対象が異なることを確認した。Gitの時刻とローカルファイルの更新時刻は、文書が選ばれた操作の逐次ログを提供しない。5秒TIMEOUTの試行間差・外側停止の根因は **UNKNOWN**。本人用統合原票は `test-results/formula-phase5-audit/phase4-profile-provenance.json`。 [固定文書](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce/docs/formula-analysis-phase4/qualification.md#L64)・[第4次提出報告](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7740199239)・[レビュー指摘](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88#pullrequestreview-6359453839)

## 全点検証を維持する隔離候補

対象は既存の網羅テスト1件。55個の互いに素な順序付き整数対を2回ずつ計算し、全93,239点の座標を比較する構造を維持した。2生成の型・長さ・全座標、設定ごとの2,304区間上限、各点の有限性、同じ精度5のトーラス式許容差を確認する。候補は直接比較で異常時の整数対、値または点番号を返し、各点での検証ライブラリー呼び出しをまとめた。他の8ケースは同じ試験内容。 [既存コード](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/src/knot.test.ts#L27-L34)

判定同等性の負対照では、Vitestの元の `toEqual`、`toBeLessThanOrEqual`、有限性、`toBeCloseTo` と候補を同じ入力へ実行。先頭・中間・末尾の座標破損、トーラス外点、長さ不一致、符号付きゼロ、NaNと正負の無限大、区間上限の境界、トーラス式の許容差の両側で元判定と一致した。正常対照と合わせ3群すべてPASS。全55組を含む既存9件の合格結果も確認した。

| 試行順 | 既定5秒の結果 | プロセス起動から終了 | 網羅テストの実行時間 |
| --- | --- | ---: | --- |
| 原試験1 | 9/9、exit 0 | 3,358 ms | 1,246 ms |
| 候補1 | 9/9、exit 0 | 1,784 ms | 個別時間の既定表示なし。9件合計88 ms |
| 候補2 | 9/9、exit 0 | 1,801 ms | 個別時間の既定表示なし。9件合計85 ms |
| 原試験2 | 9/9、exit 0 | 3,009 ms | 1,246 ms |
| 元アサートとの対照 | 3/3、exit 0 | 1,648 ms | 3群の正常・故障対照 |

2026-12-17 06:05 JST、同一PCで直列・合成負荷なし。比較4走でOS全体CPUの標本平均は13.7〜22.0%。原試験を前後に実行したが、初回プロジェクトキャッシュとバックグラウンド処理の影響は統制していない。全実行が今回は5秒枠に収まったため、候補で過去のTIMEOUTがすべて解消するかは未検証。過去の5秒失敗と20秒対照の結果はそのまま保持する。候補は隔離試作に留めた。

本人用の試行別ログは `test-results/formula-phase5-audit/knot-batch-results.json` と各ログ。再現用の小さな計算器と対照は [knot-batch.mjs](knot-batch.mjs) および [knot-batch-equivalence.test.mjs](knot-batch-equivalence.test.mjs)。[比較ハーネス](run-knot-batch.mjs) は既存mainの隔離コピーを `isolated-main` に置き、`knot-batch.mjs` をその直下、対照ファイルを `src/` に複製した状態で、専用出力ディレクトリを引数に取る。原試験・候補・対照の順序とログ名を記録する。
