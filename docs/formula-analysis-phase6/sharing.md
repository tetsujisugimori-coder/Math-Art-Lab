# 工程CP　9研究先と実在する接続契約

2026-12-17 JST、ギャラリアのWindowsローカルWORKから各既存Issueのopen状態をGitHubで読み戻した。調査 `/root/audit`、共有投稿 `/root`。共有するのは公開可能な固定版、比較条件、技術結果、未実測条件。

| 研究先・既存Issue | 共有内容 |
| --- | --- |
| Visual Presentation Lab [#23](https://github.com/tetsujisugimori-coder/visual-presentation-lab/issues/23) | Scouter Studio固定契約とMath-Art-Labの式、対象・世代を合わせるアダプター。公式試験器、ローカル接続、後続の契約拡張を区別する。 |
| Intelligent UI Museum [#126](https://github.com/tetsujisugimori-coder/intelligence-ui-museum/issues/126) | 作品、式、時刻を保つモード遷移、確認できる値の来歴と編集対象、物理VoiceOverの試験票。 |
| Loading Museum [#125](https://github.com/tetsujisugimori-coder/Loading-museum/issues/125)・[関連 #126](https://github.com/tetsujisugimori-coder/Loading-museum/issues/126) | カスタムレンズ、ヘルプスカウター、対象や世代が不一致の場合の拒否と元の作品表示の維持。 |
| WebKit Compatibility Lab [#28](https://github.com/tetsujisugimori-coder/webkit-compatibility-lab/issues/28) | ブラウザーの描画と解析の世代同期、Worker経路、物理Safariと二次的な起動・配信経路の区分。 |
| Storage Reliability Lab [#29](https://github.com/tetsujisugimori-coder/storage-reliability-lab/issues/29) | 既設5版の展開全バイト・原証拠照合、版と履歴の保存、初回画像の同名上書き事例。 |
| Execution Trust Lab [#24](https://github.com/tetsujisugimori-coder/execution-trust-lab/issues/24) | 実行・観測・受入の境界、固定世代の照合、正式CI、実機、試行別原票の根拠。 |
| git-preservation-gate [#51](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51) | 展開済み版とZIP要否、所有者の版別試験、認定保存先からの再取得・受領、正式長期保全HOLD。 |
| GitHub Actions Reliability Lab [#2](https://github.com/tetsujisugimori-coder/github-actions-reliability-lab/issues/2)・[関連 #19](https://github.com/tetsujisugimori-coder/github-actions-reliability-lab/issues/19) | [既定5秒の交互比較](timeout.md)、全座標の検証・故障対照、CI開始条件と公式原ログ回収。 |
| Linux Power Lab [#6](https://github.com/tetsujisugimori-coder/linux-power-lab/issues/6) | Omarchyの公開起動記録と、Math-Art-Labの物理GPU試験を再開するための入力、権限、実効バックエンド、端末条件。 |

## Visual Presentation Labの固定ソース

研究用実装はDraft #30のHEAD `80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5`、tree `a96ad7e4d77e453c7ceb71e3439849d72136af26`、`research/scouter-studio-v6`。VPL main `bc1ab74a67cd4b0080b6a09b3c585da17bb3c41f` の調査時点のツリーは当該SDKパスを含まない。Draftで公開参照できるSDK v0.6.0-research、`ScouterV6Core.createRuntime`、`ScouterMathV6.read`、ローカルHTTPホスト、公式契約試験器を確認した。固定された公開ソースそのものを取得し、9ファイルのGit blob・サイズ・SHA-256から同定した。 [研究Draft](https://github.com/tetsujisugimori-coder/visual-presentation-lab/pull/30)・[SDK契約](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/SDK.md)・[式サンプル](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/MATH.md)

`createRuntime` の `targetId`、`processId`、数値の `generation` はイベントの対象・処理・世代を検証する。`apply` の `eventId`・`seq`、`dismiss` の現スコープを照合し、警告キューと結果を分離する。Math読取りAPIの `generation` は固定作品のコミット文字列なので、二つの識別欄をアダプターでも区別する。`host.cjs` はローカルの `GET /v1/fixed-math` を提供する。要求は `workId`、`targetId`、`generation` と任意の `aTime`、`bTime`、`x`。余分・重複フィールドは400、別作品や別世代・範囲逸脱は422、POSTは405。外部サービスとしての公開・認証・書込み・実動作中の任意作品への接続はこの固定契約の範囲外。 [ランタイム](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/core.js)・[ローカルホスト](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/host.cjs)

対象はMath-Art-Lab第4次に固定された `twilight-catenary`（薄明の吊橋）、式 `twilight-catenary-main-cable`、要素 `twilight-catenary-main-cable-1`、世代 `f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce`。既定A=0秒、B=5秒、x=380の作品座標yは179.91392743886087と222.00638260006576。Δyの期待値42.09245516120489。読み取った応答は凍結され、操作者が編集した数式や描画状態の実測は別途由来を照合する。 [固定Mathモデル](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/math-data.js)

公式試験器 `node --test math-test.cjs evidence/contract.cjs` を取得したバイトのまま隔離実行し、Node 24.20.0で **8/8 PASS**。数値、不正入力、凍結、ブラウザー入口の別JS環境、滞留時の警告優先、GET・切断を対象とする。本体の `type:module` を継承した初回はCommonJS exportの取得で失敗し、起動したloopbackがテスト終了を待った。失敗ログを保存し、固定ファイルは同一のまま隔離親にCommonJS設定を置いて再試行した。原票 `test-results/formula-phase6-audit/vpl-v6-fixed-readback.json`、`vpl-contract-diagnosis.tap`、`vpl-contract-isolated.tap`。 [公式式試験器](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/math-test.cjs)・[公式契約試験器](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/80b379edc109b8c8fbeb836ecbe8a7871b9e7cb5/research/scouter-studio-v6/evidence/contract.cjs)

## Linux Power Labの現在地

公開記録 `LPL-BOOT-20261216-02` はOmarchy 4.6.1の私的なライブUSB起動。`nomodeset` でデスクトップに到達し、RTX5060・ドライバーを `nvidia-smi` で認識したことを記録する。通常KMS、物理GPUに処理を割り当てた描画・性能、SSDの永続運用は **NOT_TESTED**。Math-Art-Labの物理Linux試験も **NOT_TESTED**。第6次のWindows側能力観測はLinux実機試験票から分ける。 [公開原記録](https://github.com/tetsujisugimori-coder/linux-power-lab/blob/439c7966374d3c05584be5720051511fe2973949/docs/handbooks/2026-12-16-omarchy-installation/LPL-BOOT-20261216-02-Public-Record.md)
