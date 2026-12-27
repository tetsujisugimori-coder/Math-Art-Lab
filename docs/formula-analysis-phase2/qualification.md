# 第1次の限定完成確認票（工程Q・S・T）

対象は [Draft PR #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) の第1次Windows確認版です。2026-12-14 JSTにGitHubからHEADを読み戻し、所有者レビューで指定された版と一致しました。 [所有者の方針承認とP2指摘](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7701207514)

| 識別項目 | 値 |
| --- | --- |
| HEAD | `21d8eaa93089646f95423b32064454f75c49e103` |
| tree | `c3795cb657825ee5a23c96f9be9575bdb39ffbdd` |
| 版 | `formula-analysis-21d8eaa93089` |
| HTML | 112,301 B、SHA-256 `9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85` |
| ZIP | 112,533 B、SHA-256 `c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6` |
| 試験票 | 本票 `formula-analysis-owner/1`。iPhone用の共通仕様は `ukiyoe-iphone/2` |

## Q　所有者実操作の記入欄

Windowsデスクトップの **Math-Art-Lab 数式解析工房を起動** を開きます。直接開く場合は、**Math-Art-Lab-数式解析工房-PR83** フォルダー内の **Studio → Formula-Analysis-Studio.html** を開きます。起動時に版を確認し、下表の結果・観測欄を実際に操作した範囲で記入します。初期値は全件 **NOT_TESTED** です。

| 試験ID | 操作と確認する結果 | 所有者結果 | 観測 |
| --- | --- | --- | --- |
| Q-01 | 専用ショートカットまたは展開済みHTMLから起動し、猫と蛙を切り替える。 | NOT_TESTED |  |
| Q-02 | 猫の「動作解析」で「時刻 A ↔ B」を選び、`A=0.000`、`B=1.776` 秒。目の実効値 `opening` が約1から約0.06へ変わり、式形式・入力係数と区別できるか確認する。 | NOT_TESTED |  |
| Q-03 | 蛙で `A=0.000`、`B=1.820` 秒。胴の親変換と、脚の実効値・親変換を区別できるか確認する。 | NOT_TESTED |  |
| Q-04 | 数式一覧で1件選び曲線の強調を確認する。作品の曲線を選び、一覧または重なり候補から数式を逆引きする。 | NOT_TESTED |  |
| Q-05 | 係数または定義域を編集し、画面・数式詳細の変化を確認する。設定JSONを保存し、開き直して読み込み、同じ状態と原版への復帰を確認する。 | NOT_TESTED |  |
| Q-06 | 「グラフ」→「組み立てを観察」で、1式ずつ・部位ずつ追加して形ができる様子を確認する。 | NOT_TESTED |  |

記録する情報は、実施日と時刻、OSとブラウザー版、起動経路、観測した版、各項目の結果・観測、必要な画像または設定JSON。結果は `PASS`、`FAIL`、`UNKNOWN`、`NOT_TESTED`。端末名などの本人用情報と原票の保管先は本人用記録に置きます。

## S　回帰と正式CI

GitHubの再取得で #83 は現行main `5e5825e4ed5750812de3a210cd9ce3307b4b457c` に対して22パスの新規追加。既存1,367 blobのIDは両固定treeで全件一致。`src/knot.test.ts`、`src/knot.ts`、依存ロック、Pagesテスト条件も既存パスです。 [GitHub固定版比較](https://github.com/tetsujisugimori-coder/Math-Art-Lab/compare/5e5825e4ed5750812de3a210cd9ce3307b4b457c...21d8eaa93089646f95423b32064454f75c49e103)

第1次は現行mainの単体451/452。トーラス結び目1件が既定5秒を超過し、単独の20秒限度では9/9でした。現行mainの本番Pages選抜では、PlaywrightのWebServer管理時に12個票PASSと集約終了待ちTIMEOUT。Viteを外部管理した追試はChromium 6/6、Windows WebKit 6/6、合計12/12、exit 0。同じ試験定義・既存アプリの固定blobを #83 が継承することと、#83のPages全件を新たに起動したかを区別します。 [第1次検証](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#issuecomment-7671877506)

第2次は2026-12-14 23:55–23:57 JST、ギャラリア／Codex ローカルWORK（Windows NT 10.0.26300.0、Node.js 24.20.0、Vitest 3.2.7）で、両リビジョンの一致を確認した既存ランタイム入力を別々の作業域に置き、`src/knot.test.ts` を `--configLoader runner --maxWorkers 1` で順番に実行しました。試験ソース、実装、package、lock、Vite、TypeScript設定の実行時ハッシュも両作業域で一致。22追加パスは既存knotテストの入力外であり、この対照は既存ランタイムを対象とします。原票は本作業域の `test-results/formula-analysis-phase2-rst-20261214/knot-comparison.json` と4ログです。

| 時間上限 | main | PR #83 |
| --- | --- | --- |
| 5秒（既定と同じ） | 8/9、同一ケースTIMEOUT (8.511秒)、exit 1 | 8/9、同一ケースTIMEOUT (8.251秒)、exit 1 |
| 20秒（変更対照） | 9/9、該当ケース9.082秒、exit 0 | 9/9、該当ケース8.675秒、exit 0 |

以上から、両版で同じ5秒条件の失敗を再現。既定テストの判定を維持します。GitHub APIで #83 HEAD のActions実行・check runsは各0件でした。

正式CIは **HOLD**。対象HEAD/tree、重複確認、Artifact容量と期限、ジョブの実checkout、承認済み原物の受領・再取得方法を先に固定します。公開標準ランナーの通常実行に v0.4.0 §5 のランナー残予算確認の免除が当てはまる場合も、今回のPagesワークフローに含まれるArtifactとキャッシュおよび案件条件を個別に確認します。 [固定ワークフロー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[中央規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.4.0/policy.md)

## T　限定完成の判断

| 条件 | 現在の扱い |
| --- | --- |
| 猫85式と蛙95式の限定技術 | 第1次は付随資料・固定ソースについて限定技術PASS相当。所有者の3件のP2静的所見があるため、第2次の差分・履歴・異常停止を固定版で反例実行し、別担当の再審査結果を紐付ける。 |
| 合成100〜5,000式の性能 | 実作品の基本操作と数理成立から独立。第1次固定版は5,000式でフレーム間隔p95 249.9 msを観測。第2次は試験条件と副作用を明記し、実測分を報告する。 |
| 所有者のWindows実操作 | 工程Qの6項目は未記入。**NOT_TESTED**。第1次の作成担当・別担当による起動やブラウザー試験を所有者受入と混ぜない。 |
| iPhone実機・VoiceOver | 工程Uの固定版票で判断。第1次の実機結果は **NOT_TESTED**。 |
| 正式CI | 工程Sの条件が成立するまで **HOLD**。 |
| 長期保全 | 工程Rの案件範囲、保全先、保存受領、独立再取得・照合、保持・復元が成立するまで **HOLD**。 |
| 第1次限定完成・正式受入 | 限定範囲の独立審査と個別条件の結び付けが必要。現時点 **HOLD**。 |

正式受入、Draft解除、マージ、外部公開はそれぞれ所有者の判断を記録します。
