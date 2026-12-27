# 工程R　第1次原証拠の棚卸しと保全再開条件

2026-12-14 23:52–23:58 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0によるAPI再取得、PowerShell 5.1とPython 3.14.7によるハッシュ・ZIP読取りを行いました。対象は [Draft PR #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) のHEAD `21d8eaa93089646f95423b32064454f75c49e103`、tree `c3795cb657825ee5a23c96f9be9575bdb39ffbdd`。既存物の読取りと新規監査票作成を行いました。

## 確認した原証拠と複製

| 証拠群 | 2026-12-14の読戻し | 扱い |
| --- | --- | --- |
| 固定版Gitデータと要求・設計・独立審査 | GitHubのPRと双方のtreeを取得。main側1,367 blobが全て一致、PR追加22パス。 | Gitで到達可能。別の原実行データの長期保全判断は下記。 |
| Windows納品ZIPとHTML | `EDITION.json` と固定版を照合。ZIP 112,533 B、SHA-256 `c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6`、25/25 CRC、名前の重複なし。ZIP内HTMLと展開済みの112,301 BのHTMLは全バイト一致。HTML SHA-256 `9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85`。 | 局所の同一性PASS。ZIPの内部一覧・各SHA-256を新規読戻し票に保存。 |
| 納品添付の原票12件 | 版の検証記録の目録で、ブラウザー原票、再展開・CRC・Edge、固定HTML独立再生成、性能2種、既存回帰、起動、実施結果、作品画面2枚の計12/12でサイズ・SHA-256一致。 | 局所複製PASS。基準は納品時のコピー目録。 |
| ワークツリーの第1次原物 | `formula-analysis-independent` に候補・固定ブラウザー、ZIP独立CRC・独立再展開とそのEdge、独立再生成、数理と先行工房のログ。`formula-analysis-bench` に試作と固定版の性能原票。`formula-analysis-github` に固定参照と投稿内容。 | 所在を観測。候補・固定版・既存回帰・納品試行を別々に管理。 |
| iPhone実機票 | 納品版の `IPHONE-NOT-TESTED.json` に固定HEAD/tree・ZIP SHAと共通仕様 `ukiyoe-iphone/2`。 | 実機結果の欄はNOT_TESTED。空票が読めることと実機稼働は別。 |
| #83の正式CI原物 | 2026-12-14 JSTのGitHub APIで、対象HEADのActions Run・check runは各0。 | 当該HEADの公式CI原ZIPなし。第1次はローカル試験・出力。 |

ローカル棚卸しの新規原票は `test-results/formula-analysis-phase2-rst-20261214/pr83-delivery-readback.json`。所有者PC内の配布中コピーを読んだ結果です。 [第1次固定版・検証の公開記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#issuecomment-7671877506)

## 上書きされた Chromium 3画面

対象は第1次の固定main `5e5825e4ed5750812de3a210cd9ce3307b4b457c` の選抜Pages試験で、ファイル名は `chromium-production-{1280,375,390}.png` です。第1走は2026-12-13 21:00–21:02 JSTに実施。固定ファイル名のため、第2走が同じディレクトリに3枚を保存しました。

| 画像の候補 | 実測 | 判定 |
| --- | --- | --- |
| 第1走の出力先に現存する同名3枚 | 21:04:06、21:04:22、21:04:28 JST更新。82,216／38,633／38,951 B。第2走に対応。 | 第2走の画像。 |
| ワークツリー直下の試験結果にある同名3枚 | 20:52:33、20:52:38、20:52:43 JST更新。82,418／38,381／38,871 B。旧checkoutの別試行と一致する時刻帯。 | 対象の第1走とは別。 |
| 第1走の専用読戻し | WebKitの3枚が専用ディレクトリにあり、時刻は21:01:52、21:02:02、21:02:11 JST。 | WebKitの初回3枚は残存。Chromiumの補完には用いない。 |
| 第1走のブラウザー個票・実行ログ | Chromium 6/6、Windows WebKit 6/6の各終了個票があり、WebServer終了105秒TIMEOUTを記録。 | 観測の原記録を保持。画像照合の代替には用いない。 |

該当の初回Chromium画像3枚は、既知の作業結果・専用読戻し・デスクトップ配布目録の範囲では確認できませんでした。**既存出力は上書き済み、別の残存コピーはUNKNOWN。** 当初3枚のハッシュ参照が見つかった場合は照合できます。新規撮影する場合は新しい試行IDと出力ディレクトリを使います。

## 現行中央規約・EAMと案件範囲

中央main `2142ba7f5b03d105547d63f206b7d885c83cc3ff`、tree `41eed6a0fe0f75f600ffc28c0ec7061e177ab51e` を読戻し。中央規約は v0.5.0、明示差分以外は v0.4.0 と案件契約を継承。2026-12-14 18:48:14 JSTに管理PR #74がmain統合され、`GPG-CI-LOG-ACQUISITION` v1.0.0が発効しました。公式Run・attemptの一括ログZIPとその受領票の手順を具体化する標準です。Drive第2号の用途は認定範囲内の分類済み非機密一般CI原証拠。Gitで要件が完結するLevel 1資料、ローカル実測原物や配布ZIPは個別の適用確認が必要です。 [現行規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)・[標準取得PR #74](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/74)・[取得標準](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/operations/EAM-25-Acquisition-Standard.md)・[認定先台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/registry.md)

既存のMath-Art-Lab #75の旧Run `48408305698` 3原物は、案件承認を経て認定Drive第2号への新規保存、担当分離のある直接再取得・全バイト照合、隔離復元が成立した事例です。今回の [所有者の方針承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7701207514) は工程Rの実施を含みますが、PR #83のローカル原物・配布ZIPを受け入れる特定の認定範囲、既存案件への拡張承認、現在容量、確定保存先ID、受領票は公開読み戻し範囲で確認できませんでした。Vault・Archive・Libraryについても、今回の重要原証拠の正式長期保全に結び付く当該案件記録は未確認です。 [旧案件の正式保全](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[中央の旧案件ET結果](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7661091078)

EAMの中央 #75（手動保全管理の隔離統合試作）と #76（隔離検証・複数実行来歴）は現在open/Draft。台帳の現用反映、台帳の世代下限、確定対象の同一性、実効書込み、復元元の確認は案件の運用記録で判断します。公式標準の発効と機能の正式運用は個別の状態です。 [EAM #75](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/75)・[EAM #76](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/76)

**今回の正式長期保全はHOLD。** 再開時は、対象原物と分類、適用される認定版・保存領域と容量、保全責任者・保持期間、既存案件と今回の承認範囲、担当分離のある直接再取得先、復元照合を受領票に結び付けます。起動経路の確認とローカルコピーの同一性は観測済みです。
