# 工程AV・AW・AX・AY　版別受入、所有者試験、既存回帰

2026-12-16 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0、Windows PowerShell 5.1、Node.js 24.20.0を使用した。

## AV　対象版と受入条件

| 版 | 固定HEAD / tree | 受入の技術範囲と未達条件 |
| --- | --- | --- |
| 第1次 #83 | `21d8eaa93089646f95423b32064454f75c49e103` / `c3795cb657825ee5a23c96f9be9575bdb39ffbdd` | 猫・蛙の限定技術完成候補。第2次のP2修正はこの版へ遡及せず、第1次固有の編集・履歴挙動で判断する。 [固定Draft](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83)・[レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#pullrequestreview-6331876655) |
| 第2次 #86 | `74201a352538380c2345ef3e985709fa687db14c` / `b394ecf5a975c40f5490f142c0f70d6faa401598` | 7作品・8モード、編集世代、履歴・因果、文字窓の技術的中間完成。5,000式統合の時刻更新p95 33.4msは目標33.3ms以下に未達。 [固定Draft](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86)・[レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86#pullrequestreview-6340131072) |
| 第3次 #87 | `8b147127fb2e81826235f71095e6c75c176fae20` / `365401ea77c1ec8c10904b891faf7cea4d2189c6` | 3工房統合、9作品、制作過程・レンズ・因果表示の技術的中間完成。5,000式統合の描画時刻発行p95 149.9/150.0msで33.3ms/16.7msに未達。 [固定Draft](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87)・[レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87#pullrequestreview-6353744751) |

GitHub APIで `main→#83→#86→#87` の直接親と固定tree、3件ともopen/Draftであることを確認した。mainは `5e5825e4ed5750812de3a210cd9ce3307b4b457c` / tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba`。第3次の所有者レビューは `COMMENTED`、固定文書と提出報告の範囲。第4次AV〜BKの15項目を明示承認し、通常作品・統合ポータルの受入と大量式性能を分ける。大量式の未達を持ち越し、式数を作品受入の上限にする指示はない。3版とも所有者Windows実操作とiPhone実機・VoiceOverは **NOT_TESTED**。正式受入、正式CI、長期保全は **HOLD**。開発承認と別に、正式CI起動・保全実行・物理端末操作・正式受入・Draft解除・マージ・公開の範囲を確認する。 [所有者の15項目承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7739271603)

### Windows所有者空欄票

各版のデスクトップ用ショートカットか `Studio/Formula-Analysis-Studio.html` から開く。第3次は **Math-Art-Lab 3工房統合ポータル 第3次を起動**。版を取り違えないよう [固定版・配布ハッシュ](preservation.md) を確認し、実施日、OS・ブラウザー版、起動経路と操作結果を記録する。試作や担当者試験、展示の起動確認は所有者の受入記録と分ける。

| ID | 所有者の確認操作 | 第1次 | 第2次 | 第3次 |
| --- | --- | --- | --- | --- |
| AV-01 | 起動し猫・蛙を切り替える | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-02 | 猫の目でA=0秒、B=1.776秒。まばたき実効値と式・係数の違いを見る | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-03 | 蛙の例をA=0秒、B=1.820秒で比べ、胴の親変換と脚の局所変化を読む | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-04 | 一覧と曲線を両方向に選び、重なり候補を確認 | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-05 | 編集・同版のJSON保存／読込み・原版への復帰 | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-06 | 一式／部位ずつ増やし、完成画へ復帰 | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| AV-07 | 浪裏・赤富士へ移り、モードを切り替える | 対象外 | NOT_TESTED | NOT_TESTED |
| AV-08 | 編集前の履歴を復元し、当時のモデル世代・時刻を確認 | 対象外 | NOT_TESTED | NOT_TESTED |
| AV-09 | 依存・因果表示と小窓を切り替え、現在の作品と対応を確認 | 対象外 | NOT_TESTED | NOT_TESTED |
| AV-10 | 3工房を往復し、作品・選択式・時刻・ズームの引継ぎを確認 | 対象外 | 対象外 | NOT_TESTED |
| AV-11 | 「砂脈の暦」「灯が描く焦線」の時刻変化とレンズ・選択を確認 | 対象外 | 対象外 | NOT_TESTED |

`test-results/formula-phase4-audit/owner-windows-pr83-blank.json`、`owner-windows-pr86-blank.json`、`owner-windows-pr87-blank.json` に版別空欄JSONを作成した。観測、証拠、実施時刻は空欄。

## AW　iPhone Safari・VoiceOver試験準備

3版の配布目録と既存の `ukiyoe-iphone/2` 共通21項目を読み戻し、新しい個票にHEAD/tree/HTML・ZIPのSHA-256とサイズを結び付けた。第2次・第3次の付属LAN起動キットのループバック試験は既報であり、実機でのSafari、VoiceOver、ChatGPT添付の確認はすべて **NOT_TESTED**。許可済みの別経路が成立した場合も、経路別に同じ版と観測時刻を記録する。 [第3次レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87#pullrequestreview-6353744751)

| 経路 | 取得条件と確認項目 | 試験状態 |
| --- | --- | --- |
| Safari ローカル | 所有者端末に渡した同一HTML。Filesのクイック表示とSafariでの文書起動を区別。作品切替と数式選択を確認。 | NOT_TESTED |
| Safari 家庭内LAN HTTP | 所有者が許可した私的ネットワーク、同じ固定版。PCのループバック試験と区別。描画、タッチ、縦横、再生・シーク、復帰を確認。 | NOT_TESTED |
| iPhone ChatGPT添付表示 | 対象HTMLを識別したうえで開けるか、画面が表示されるか、操作・ファイル入力が動くかを別々に記録。Safariの結果と区別。 | NOT_TESTED |
| Safari HTTPS | 承認済み確認先がある場合のみ。ローカルと外部サーバーの違いを記録し、用途未確認の公開・契約変更を含めない。 | NOT_TESTED |
| VoiceOver | 実機で画面・式・選択結果・警告の名称とフォーカス移動、再生中の通知、復帰を確認。 | NOT_TESTED |

個票 `test-results/formula-phase4-audit/iphone-pr83-blank.json`、`iphone-pr86-blank.json`、`iphone-pr87-blank.json` に共通票と接続経路の空欄を保存。端末OS・Safari版・機種、操作時刻、アクセシビリティ設定、観測は記入されていない。

## AX　既存トーラス結び目TIMEOUT

GitHubで読み戻した固定ツリーはmainの1,367既存パスが#83・#86・#87で同じblob ID・mode。Pagesワークフローと選抜試験、`src/knot.test.ts`、`src/knot.ts`、`src/knot-geometry.ts`、Vite／TypeScript設定、依存ロックもその範囲にある。既存テストの入力は同一で、各版の新規工房試験の成功や公式CI実行を示すものではない。 [mainから#87のGit差分](https://github.com/tetsujisugimori-coder/Math-Art-Lab/compare/5e5825e4ed5750812de3a210cd9ce3307b4b457c...8b147127fb2e81826235f71095e6c75c176fae20)

| 時期と条件 | 観測結果 |
| --- | --- |
| 第1次、全Vitest既定 | 451/452、結び目の網羅試験が5秒TIMEOUT。対象単独の20秒対照は9/9。 |
| 第2次、main/#83の同条件 | 5秒では双方8/9。同じ試験で8.511／8.251秒。20秒では双方9/9、exit 0。 |
| 第2次、低い宿主CPU稼働率の別再走 | 5秒のままmain/#83とも9/9、exit 0。実行全体3.299／3.076秒、平均OS CPU 11.8／10.5%。外部負荷を固定していない事後観測。 |
| 第3次、main/#83/#86 | `.vite`なし／同じキャッシュありの冷温5秒は全6試行8/9。合成CPUループ1個の併走ではmain/#86が8/9、#83は外側35秒で結果なし。20秒対照は#86が9/9・exit 0。mainは9/9表示後に外側停止。#83は外側停止。 |
| 第3次固定#87の既存入力 | 冷8.543秒／温8.503秒で5秒TIMEOUT、各8/9・exit 1。外側35秒の停止なし。OS CPU平均15.9／13.5%、物理メモリー使用約13.7–13.9 GiB、合成負荷なし。 |
| 第4次の既存mainの再走 | 2026-12-16 00:11 JST、冷8.774秒／温8.840秒で同じ5秒TIMEOUT、各8/9・exit 1。外側35秒の停止なし。CPU平均24.5／22.9%、物理メモリー使用13.11–13.49／12.99–13.06 GiB。対象1件を20秒枠で再走し、10.507秒でPASS・exit 0。 |

既存コードを読むと、対象1件は互いに素な順序付き整数対55組を網羅し、1回目に計93,239点を評価、同じ座標列を再生成して照合する。各点で有限性・トーラス式の2アサーションを行うため、内側だけで186,478回。これはコードから得た実行量で、測定環境ごとの所要時間や根因を単独で証明しない。Vitestの5秒による個別失敗と、外側プロセス停止を別に記録する。既定5秒は変更していない。 [固定テスト](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/src/knot.test.ts#L27-L34)・[固定サンプラー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/src/knot.ts)

第4次の再走は既存mainで固定した入力を専用作業域に複製し、1 worker・`configLoader runner`・直列・合成負荷なし。`.vite`の有無を確認した。OSキャッシュ、常駐処理、CPU周波数は制御していない。対象1件の20秒対照では最初のCPUプロファイル出力は0件。出力パスの表記を変更した別試行は8.955秒でPASS・exit 0、CPUプロファイル2本を回収したがCLI待機と起動時診断の記録で、テストworker内の処理は未観測。数値の版差・外側停止・長時間化の根因は **UNKNOWN**。原票は `test-results/formula-phase4-audit/main-knot-environment-study.json`、`knot-profiled-control-v2.json` と試行別ログ。

## AY　正式CIの判断

先行3固定HEADはActionsのRun・check runとも各0。確認時に対象リポジトリの `queued` と `in_progress` は各0。GitHub Pages workflowのmain向け検証にはUbuntu標準ランナー、npmキャッシュ、14日Artifactがあり、mainへのpushかmainでの手動実行は別のデプロイ条件を持つ。開始時は固定版・実checkout・重複、公開標準ランナーの料金区分と案件予算、停止、保存容量・期限、Artifactと公式Run/attemptログの取得権限、証拠分類と認定経路、個別承認を確認する。公開標準ランナーの免除はArtifact・キャッシュ・外部費用・案件条件を確定しない。条件未成立で **HOLD**。 [固定workflow](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[中央規約 v0.4.0](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.4.0/policy.md)
