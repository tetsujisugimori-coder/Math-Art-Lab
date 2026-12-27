# 工程AD　共同研究の共有先

2026-12-14 JST、ギャラリアの Codex ローカルWORKで GitHub CLI 2.96.0を使用し、六つの既存Issueの本文と状態を取得しました。対象は [所有者が承認した共有範囲](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7701207514) です。この台帳の投稿先は、各既存Issueへの追記候補です。

| 共同研究先 | 取得した既存Issue・状態 | 持ち込む事例と次の比較 |
| --- | --- | --- |
| Visual Presentation Lab | [#11 情報演出小窓](https://github.com/tetsujisugimori-coder/visual-presentation-lab/issues/11) open。補助 [#4 数式浮世絵の映像表現・描画性能](https://github.com/tetsujisugimori-coder/visual-presentation-lab/issues/4) open | 鑑賞を続けながら、部位・式・該当時刻・変更理由を示す文字小窓。主画面の占有、再生中の可読性、固定式と変化式の区別、表示を閉じたときの鑑賞継続を対照にする。 |
| Intelligent UI Museum | [#126 UI・視覚表現の相互共有](https://github.com/tetsujisugimori-coder/intelligence-ui-museum/issues/126) open。実機票の関連 [#120](https://github.com/tetsujisugimori-coder/intelligence-ui-museum/issues/120) open | 一覧・部位ツリー・曲線の双方向選択、重なり候補、狭幅表示、数字と単位の読み順、履歴世代の表示。第1次の携帯幅エミュレーションと、第2次の実機・VoiceOver結果を観測環境ごとに区別する。 |
| WebKit Compatibility Lab | [#28 画面状態同期・試験設計](https://github.com/tetsujisugimori-coder/webkit-compatibility-lab/issues/28) open。別事例 [#30 Math-Art-Lab 009](https://github.com/tetsujisugimori-coder/webkit-compatibility-lab/issues/30) open | `file://`、ループバックHTTP、家庭内LANの起動・保存・復帰、MathMLの表示と読み上げ、Workerの可否を観測交差表にする。Windows WebKitとiPhone Safariを独立条件にし、原因が未確認の差は同一根因と扱わない。 |
| Storage Reliability Lab | [#29 EAM保全・復元構造](https://github.com/tetsujisugimori-coder/storage-reliability-lab/issues/29) open | 編集前後、時刻、モデル世代、履歴JSONを保存し、過去の評価状態を復元する事例。旧世代の保持、誤った世代の差し替え拒否、再試験の原票出力先分離を比較する。 |
| Execution Trust Lab | [#24 対象別証明強度と実行証明技術工房](https://github.com/tetsujisugimori-coder/execution-trust-lab/issues/24) open。照合同一性の補助 [#21](https://github.com/tetsujisugimori-coder/execution-trust-lab/issues/21) open | 固定ソースの同一性、独立数理計算、実際の曲線・グラフでの観測、変更因果の帰属を別の根拠とした事例。実行環境と観測主体が違う対照を比較する。 |
| git-preservation-gate | [#51 共通レビューと納品経路](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51) open。 [第1次の既存共有](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51#issuecomment-7671837126) あり | ZIP不要Windowsレビュー、固定HTMLとZIPの照合、復元・保全の経路、原画面の出力世代分離。所有者の操作結果を、版ごとの閲覧・起動・受入状態に関連付ける。 |

公開用の要約は研究手法、固定Git参照、試験条件、公開可能な結果を用います。本人用の試験票、端末個体情報、私的な保存パス、資格情報、原票の実所在は本人用に保持します。関連研究への追記は共同検討の記録であり、実装・導入・採用・受入は各案件で判断します。
