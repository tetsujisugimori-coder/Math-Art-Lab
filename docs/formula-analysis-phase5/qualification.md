# 工程BL・BM・BO・BZ　版別受入、端末試験、共同研究

2026-12-17 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0、Windows PowerShell 5.1で各正本を読み戻した。

## BL　受入対象と依存関係

| 版 | 固定HEAD / tree | 固定版で確認する範囲 |
| --- | --- | --- |
| 第1次 #83 | `21d8eaa93089646f95423b32064454f75c49e103` / `c3795cb657825ee5a23c96f9be9575bdb39ffbdd` | 猫・蛙の鑑賞、解析、編集の限定技術完成候補。 [PR #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) |
| 第2次 #86 | `74201a352538380c2345ef3e985709fa687db14c` / `b394ecf5a975c40f5490f142c0f70d6faa401598` | 7作品・8モード、世代付き履歴、因果、小窓の技術的中間完成。5,000式の時刻更新p95 33.4msで目標33.3ms以下はFAIL。 [PR #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86) |
| 第3次 #87 | `8b147127fb2e81826235f71095e6c75c176fae20` / `365401ea77c1ec8c10904b891faf7cea4d2189c6` | 9作品、3工房統合、レンズ、制作過程の技術的中間完成。5,000式の固定60秒×2の描画時刻発行p95 149.9／150.0msは目標未達。 [PR #87](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87) |
| 第4次 #88 | `f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce` / `9c1b0e65c50a65d596a68d54d57e3e7fb4a195a2` | 通常作品の技術試験PASS、11作品の技術的中間完成。5,000式の固定60秒×2の描画p95 33.4／150.0msはFAIL。 [PR #88](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88)・[COMMENTEDレビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88#pullrequestreview-6359453839) |

GitHub APIで `main→#83→#86→#87→#88` のHEAD・tree・直接親、4件ともopen/Draftを確認。現在のmainは `5e5825e4ed5750812de3a210cd9ce3307b4b457c`、tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba`。先行版の結果は当該固定版に紐付ける。第5次BL〜CAの16項目は明示承認済み。通常作品の技術・操作受入と大量式の性能受入は判定条件が異なり、作品の数式数の一律上限は設けない。所有者Windows操作、物理iPhone・VoiceOver、物理GPUは **NOT_TESTED**。正式CI、正式長期保全、正式受入は **HOLD**。 [所有者16項目承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7748612062)

## BM　所有者Windows・iPhoneの版別空欄票

先行4版はデスクトップの版名入りショートカットか、同じ版の `Studio/Formula-Analysis-Studio.html` から開く。版・HEAD・tree・HTML/ZIPのハッシュを [配布照合](preservation.md) と合わせて確認する。操作票は実施時刻、OS、ブラウザー版、起動経路、観測を所有者が記入できる形式。全項目の初期値は **NOT_TESTED**。

| 試験ID | 確認操作 | 対象版 |
| --- | --- | --- |
| BL-01 | 専用ショートカットから起動し、猫・蛙を切り替える。 | #83〜#88 |
| BL-02 | 猫の目を選んでA=0秒、B=1.776秒を比較。実効値と式・入力係数を読む。 | #83〜#88 |
| BL-03 | 蛙でA=0秒、B=1.820秒を比較。胴の親変換と脚の局所変化を読む。 | #83〜#88 |
| BL-04 | 一覧から曲線へ、曲線から数式へ相互選択。重なり候補を使う。 | #83〜#88 |
| BL-05 | 編集・JSONの保存と読込み・原版への復帰を確認。 | #83〜#88 |
| BL-06 | 1式／部位ずつ追加して完成画に戻る。 | #83〜#88 |
| BL-07 | 浪裏・赤富士を選び、モードを切り替える。 | #86〜#88 |
| BL-08 | 編集前の履歴の時刻・世代を復元する。 | #86〜#88 |
| BL-09 | 依存・因果と文字窓を切り替えて鑑賞を続ける。 | #86〜#88 |
| BL-10 | 3工房を往復し、作品、選択式、時刻、ズームを確認する。 | #87・#88 |
| BL-11 | 「砂脈の暦」「灯が描く焦線」の時刻変化とレンズ選択を確認。 | #87・#88 |
| BL-12 | 「薄明の吊橋」「月の幅」で表示対象を選び、表示された数式と描画を確認。 | #88 |
| BL-13 | 制作再構成の順序を変更し、復元して完成画と対応を見る。 | #88 |

Windows空欄JSONは `test-results/formula-phase5-audit/owner-pr{83,86,87,88}-blank.json`。四つの試験票に個別の版を固定し、新版の修正を既存版の所有者受入に転用しない。

iPhoneの4版空欄票は `iphone-pr{83,86,87,88}-blank.json`。共通 `ukiyoe-iphone/2` の21項目、機種・iOS・Safari・試験時刻と固定アーカイブの実測欄を保持し、以下の4経路を追加した。端末準備までを実施し、家庭内LANへの参加・実機操作は所有者の個別承認・実施条件待ち。

| 経路 | 比較する観測 |
| --- | --- |
| iPhone Safari ローカルHTML | Filesのクイック表示、Safari文書としての起動、作品切替・曲線選択・JSONを個別記録。 |
| Safari 家庭内LAN HTTP | 許可された私的ネットワークで、指定した版を識別。画面表示、タッチ、縦横、再生・シーク、復帰、VoiceOverを記録。 |
| iPhone ChatGPT添付プレビュー | 開けるか、HTMLが描画されるか、数式・タッチ・保存／復元が操作できるかの個別観測。 |
| Safari HTTPS | 承認済みのプレビュー先が存在するときに同一版・操作を確認。接続範囲、失効、配信物の同定を記録。 |

VoiceOverでは式・曲線選択・警告の名称、フォーカス順、時刻通知、再生中の操作継続を端末上で観察する。Windows WebKit、モバイル幅エミュレーション、PCのLANループバックの結果を各端末経路と分ける。新Linux PCの物理GPUも別試験で、装置アクセス、使用許可、GPUドライバーと実効バックエンドが揃った環境で計測する。

## BO　正式CIの開始条件

先行4固定HEADについて GitHub Actions run と check run は各0件。開始時は当該固定HEAD/tree、実checkout、重複Run、予算・停止設定、容量・期限、公式Run/attemptとArtifact取得権限、証拠分類・認定先・保持・個別承認を照合する。現行Pages workflowはmain向けpull requestでnpmキャッシュと検証Artifactを使い、main pushとmain手動実行にデプロイ条件を持つ。公開標準ランナーの料金区分と外部費用・Artifact・キャッシュは適用条件を個別に確認する。適格経路・承認は未確認で **HOLD**。 [固定workflow](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[中央規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)

## BZ　共同研究8先

既存Issueのopen状態を読み戻した。VPLが汎用スカウターの主担当で、Math-Art-Labが数式・作品・専門解析の正本。共有内容は公開可能な固定版・測定条件・未達事項とし、投稿は統括担当が実施する。 [主担当方針](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7722389237)

| 研究先 | 既存Issue | 持ち込む比較 |
| --- | --- | --- |
| Visual Presentation Lab | [#23 汎用スカウター主担当](https://github.com/tetsujisugimori-coder/visual-presentation-lab/issues/23) | 作品・式の根拠付き観測と演出、共有係数・不変量・予測／実測の読み分け。 |
| Intelligent UI Museum | [#126 UI相互共有](https://github.com/tetsujisugimori-coder/intelligence-ui-museum/issues/126) | モード間状態保持、共有／個別編集、予測結果と実測値の選択・読み上げ。 |
| Loading Museum | [#125 カスタムレンズ](https://github.com/tetsujisugimori-coder/Loading-museum/issues/125)・[関連 #126](https://github.com/tetsujisugimori-coder/Loading-museum/issues/126) | 作品・式・係数・時刻の読み取り契約、レンズ追従、選択候補、主操作の継続。 |
| WebKit Compatibility Lab | [#28 画面状態同期](https://github.com/tetsujisugimori-coder/webkit-compatibility-lab/issues/28) | Worker・OffscreenCanvas、描画世代と解析世代、端末Safari・ChatGPT内HTMLの観測。 |
| Storage Reliability Lab | [#29 EAMの保全・復元](https://github.com/tetsujisugimori-coder/storage-reliability-lab/issues/29) | 版別履歴・制作再構成の往復、旧証拠の各版照合、失敗試行を保持した世代分離。 |
| Execution Trust Lab | [#24 対象別証明強度](https://github.com/tetsujisugimori-coder/execution-trust-lab/issues/24) | 予測と実測の帰属、物理・模擬バックエンド区分、異物注入と世代一致の観測。 |
| git-preservation-gate | [#51 ZIP不要の共通レビュー](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51) | 4先行版の配布読戻しと次の版の個別導線、保全原票・操作・正式受入の独立状態。 |
| Actions Reliability Lab | [#2 Math-Art-Lab回帰不安定性](https://github.com/tetsujisugimori-coder/github-actions-reliability-lab/issues/2)・[原ログ #19](https://github.com/tetsujisugimori-coder/github-actions-reliability-lab/issues/19) | 既存5秒TIMEOUTと外側停止の区別、全点検証を保った研究候補、原試行を残す既定条件比較と正式CI開始条件。 |
