# 工程AF・AG・AI　既存版の受入、所有者試験、CI条件

2026-12-15 JST、ギャラリアの Codex ローカルWORKで担当 `/root/audit` が読み戻しと回帰試験を実施。GitHub CLI 2.96.0、Git 2.53.0.windows.1、Node.js 24.20.0を使用。

## AF　対象と承認の範囲

| 対象 | 固定版と依存 | 現行判定 |
| --- | --- | --- |
| GitHub main | `5e5825e4ed5750812de3a210cd9ce3307b4b457c` / tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba` | 既存回帰の比較基点。 [固定main](https://github.com/tetsujisugimori-coder/Math-Art-Lab/commit/5e5825e4ed5750812de3a210cd9ce3307b4b457c) |
| 第1次 #83 | `21d8eaa93089646f95423b32064454f75c49e103` / tree `c3795cb657825ee5a23c96f9be9575bdb39ffbdd`、main基点 | open/Draft、未マージ。猫と蛙の限定技術完成候補。所有者操作・iPhone・VoiceOverはNOT_TESTED。正式CI・長期保全・限定完成の受入はHOLD。 [固定版](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83)・[静的レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#pullrequestreview-6331876655) |
| 第2次 #86 | `74201a352538380c2345ef3e985709fa687db14c` / tree `b394ecf5a975c40f5490f142c0f70d6faa401598`、#83固定HEADを基点 | open/Draft、未マージ。技術的中間完成、総合PARTIAL。5,000式の時刻更新p95 33.4msは目標33.3ms以下に未達。所有者操作・iPhone・VoiceOverはNOT_TESTED、正式CI・長期保全・正式受入はHOLD。 [固定版](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86)・[静的レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86#pullrequestreview-6340131072) |

両レビューは固定ソース・提出記録を対象としたGitHub `COMMENTED`。第2次で修正したP2の3件は第1次の固定版に遡及適用しない。第2次レビューは別に、モデル識別、編集状態の依存表示、描画順と学習順、定義域変更時の標本対応の4件を候補として挙げた。第3次では正常対照と反例を固定版上で検証する。旧数式浮世絵経路は `#75→#76→#78→#77→#79→#81`、`#78→#80`。#75〜#81はopen/Draftで、#83・#86の基点には含まれない。対象の造形来歴は各固定ソース参照を用いる。 [所有者10項目承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7714870234)

関連する既存Issueは、描画・演出研究 [#69](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/69)、数式アート演出工房 [#72](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/72)、数式浮世絵工房 [#74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74)、今回の数式解析工房 [#82](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82)、専門スカウター [#85](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/85) 。いずれも取得時open。

汎用スカウター、共通演出窓の技術はVisual Presentation Labが主担当。数式解析・作品制作の正本はMath-Art-Lab。第3次開発は承認済み。正式CIの起動、保全先への正式保存、プレビューの公開、Draft解除、受入およびマージはそれぞれの根拠を要する。 [担当移管の所有者決定](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7722389237)

## AG　所有者Windows操作の空欄票

版ごとにデスクトップのショートカット **Math-Art-Lab 数式解析工房を起動**（#83）または **Math-Art-Lab 数式解析工房 第2次を起動**（#86）を開く。同じ版のフォルダー内にある `Studio/Formula-Analysis-Studio.html` でも確認できる。先に版・OS・ブラウザーの情報を記録し、各操作の見え方を観測欄に残す。[固定版とハッシュ](preservation.md)と照合する。

| 試験ID | 操作・確認点 | #83所有者結果 | #86所有者結果 | 観測 |
| --- | --- | --- | --- | --- |
| AG-01 | 対象版から開き、猫と蛙を切り替える。 | NOT_TESTED | NOT_TESTED |  |
| AG-02 | 猫の目を選び、動作解析でA=0秒、B=1.776秒。まばたきの実効値が約1から約0.06へ変わることを確認。 | NOT_TESTED | NOT_TESTED |  |
| AG-03 | 蛙の胴でA=0秒、B=1.820秒。胴の局所形状と親変換、脚の実効値を確認。 | NOT_TESTED | NOT_TESTED |  |
| AG-04 | 一覧で式選択→曲線強調、絵の曲線選択→重なり候補と数式を確認。 | NOT_TESTED | NOT_TESTED |  |
| AG-05 | 編集、JSON保存、同じ版で読込み、原版への復帰を確認。 | NOT_TESTED | NOT_TESTED |  |
| AG-06 | グラフで1式ずつ、部位ずつ追加。完成画への復帰を確認。 | NOT_TESTED | NOT_TESTED |  |
| AG-07 | 第2次で浪裏・赤富士および他の作品へ切り替え、8モードから閲覧を切り替える。 | 対象外 | NOT_TESTED |  |
| AG-08 | 第2次で編集前の履歴を選び、当時のモデル世代・時刻と再現画を確認。 | 対象外 | NOT_TESTED |  |
| AG-09 | 第2次で依存／因果表示を読み、対応する曲線を確認。小窓を使い、鑑賞を継続できるか確認。 | 対象外 | NOT_TESTED |  |

所有者自身が操作した版の結果を記入する。利用環境、確認日時、起動経路、版、観測、必要な画面または設定JSONを票と対にする。開発担当、独立技術審査、所有者はそれぞれの観測を記録する。iPhone SafariとVoiceOverは共通仕様 `ukiyoe-iphone/2` を利用。Windowsの携帯幅・WebKit観察と実機票は独立させる。

手元の空欄票は `test-results/formula-phase3-audit/owner-windows-pr83-blank.json`（6件）と `owner-windows-pr86-blank.json`（9件）。`performedAt`、OS、ブラウザー、起動経路、観測と証拠は未記入。

## AI　正式CIの開始条件

正式CIはHOLD。現行Pagesは `pull_request` の対象がmain、検証ジョブは `ubuntu-24.04` でnpmキャッシュ、Artifact（14日）を使用。公開標準ランナーのランナー料と、Artifact・キャッシュ・外部費用・停止条件を個別に確認する。mainのpush／mainでの手動実行にはデプロイ経路があるため、開発Draftの試行経路と明示的に区別する。 [固定ワークフロー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[中央 v0.4.0 §5](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.4.0/policy.md#5-ciと公開成果物)

正式試行の固定HEAD/tree、実checkout、予定Run・重複の有無、予算・停止限度、容量と保全期限、原Run/attemptログ・Artifactを取得する権限、証拠分類と適格な受領先を記録して開始判断に渡す。中央の原証拠取得標準は正式試行が生成した原物の受領に適用する。第1次の既存mainの選抜Pages回帰12/12はローカルViteの外部管理で得た結果です。 [第1次の実行記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#issuecomment-7671877506)

### 既存トーラス結び目の冷温・負荷対照

GitHubの再帰treeはmain 1,367 blob、#83 1,389、#86 1,418。main側の全1,367 blobは両Draftに同じIDで存在し、CI workflow、Pages選抜、`src/knot.test.ts`、`src/knot.ts` を含む。調査時点のActions/check runsは #83・#86 とも各0件。既存アプリの固定入力同一性と公式CIの実行は別に扱う。 [main→#86の固定比較](https://github.com/tetsujisugimori-coder/Math-Art-Lab/compare/5e5825e4ed5750812de3a210cd9ce3307b4b457c...74201a352538380c2345ef3e985709fa687db14c)

ギャラリア・WindowsのNode 24.20.0と既存Vitest 3.2.7を使用。上記treeで同じと確認した既存実行入力を別ディレクトリに複製し、`--configLoader runner --maxWorkers 1`。各版で `.vite` が存在しない初回を冷間、同じディレクトリで `.vite` が存在する再走を暖間とした。OSファイルキャッシュは制御していない。合成負荷は別NodeプロセスのCPUループ1個を個々の試行中に起動。全試行は順番に実施し、外側の停止上限は35秒。OS全体のCPU稼働率はサンプリングしたが、他の作業は静止させていない。対象プロセスの時刻、シグナル、CPU標本、実行入力6件の各版実測SHA-256を `test-results/formula-phase3-audit/knot-matrix.json` と試行別ログに保存した。

| 条件 | main | #83 | #86 |
| --- | --- | --- | --- |
| 5秒・冷間 | 8/9、同一項目TIMEOUT、該当25.248秒 | 8/9、同一項目TIMEOUT、11.101秒 | 8/9、同一項目TIMEOUT、11.275秒 |
| 5秒・暖間 | 8/9、同一項目TIMEOUT、10.904秒 | 8/9、同一項目TIMEOUT、13.182秒 | 8/9、同一項目TIMEOUT、13.057秒 |
| 5秒・CPUループ併走 | 8/9、同一項目TIMEOUT、12.676秒 | 外側35秒でSIGTERM、ケース結果なし | 8/9、同一項目TIMEOUT、14.846秒 |
| 20秒・暖間の追加対照 | 9/9の表示後、外側35秒でSIGTERM。集約未成立 | 外側35秒でSIGTERM、ケース結果なし | 9/9、exit 0、該当9.323秒 |

5秒条件の失敗は冷間・暖間とも既定のトーラス結び目網羅試験で再現した。CPUループ併走、外側シグナル終了、既定試験での単体失敗は別結果扱い。今回の平常CPUの標本平均は38.1–42.1%。回帰判定の対照には同一入力と同じ時間上限の再現を用い、走行時間の差やSIGTERMの根因はUNKNOWN。第2次の限定20秒対照ではmainと#83はともに9/9・exit 0。これらの成功から既定5秒の失敗を消さない。 [第2次の同条件比較](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/74201a352538380c2345ef3e985709fa687db14c/docs/formula-analysis-phase2/qualification.md)
