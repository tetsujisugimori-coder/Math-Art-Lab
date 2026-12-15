# 工程AJ　固定配布物と原証拠の棚卸し

2026-12-15 20:49–20:54 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0、PowerShell 5.1、Python 3.14.7を使用。配布原物は読み取り専用で照合した。

## デスクトップ配布の読戻し

| 参照 | HTML | ZIP | ZIP全メンバー／納品原票 |
| --- | --- | --- | --- |
| [第1次 #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#issuecomment-7671877506)、`formula-analysis-21d8eaa93089` | 112,301 B、`9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85` | 112,533 B、`c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6` | 25/25 CRC・展開先との実バイト、12/12 添付原票のSHA-256・サイズ一致 |
| [第2次 #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86#issuecomment-7703855649)、`formula-analysis-phase2-74201a352538` | 220,569 B、`34ae13ab848b36cf49b7194d84b6804ffc2b3960a89cb00e5c511337c08455ab` | 228,284 B、`a842dba3c0456893ceec8c0766367e9f406d332234ece4dbaeabd1bf825e5051` | 59/59 CRC・展開先との実バイト、27/27 添付原票のSHA-256・サイズ一致 |

どちらも外部目録のHEAD/treeはGitHub参照に一致。デスクトップのZIPとHTMLは同一PC上の作業域控えとそれぞれ全バイト一致した。ZIPの全ファイルを現在の展開済み`Studio`の各ファイルと比較し、重複名は0件だった。第1次と第2次で証拠目録のファイル名キーが `file` と `name` で異なるため、照合器は双方の既存形式を読んだ。両デスクトップには専用起動ショートカットが現存する。今回の読取りは同一性確認として扱い、所有者操作の結果は [版別試験票](qualification.md) に記録する。

ローカル原票は `test-results/formula-phase3-audit/delivery-readback.json`。ZIP内各項目のサイズ・SHA-256・CRC、展開先との比較、納品原票を持つ。

## 初回Chromium試験画像3枚の追加探索

第1次のmain本番選抜で2026-12-13 21:00–21:02 JSTに生成された初回 `chromium-production-{1280,375,390}.png` が対象。次の試行が同じ出力名を使用し、元の出力位置は上書き済み。既知の第1次作業域・主checkoutの試験結果・旧worktreeの試験結果、両デスクトップ納品フォルダー、Downloadsを読み取り検索した。完全名パターンに21件が一致したが、対象時間帯・試行の3枚を回収できる候補は0件。次走の3枚、旧checkoutの同名画像、初回WebKitの控え3枚は別の観測です。初回のChromium 6/6終了個票とWebServer終了TIMEOUT原ログは残存する。

判定は **既知出力位置の上書き確認・探索範囲で未回収**。別のファイル名やバックアップ等に元画像が存在するかはUNKNOWN。新規対照を保存するときは試行ID・新規出力先を先に固定する。検索したパスおよび候補のサイズ・SHA-256・時刻の本人用原票は `test-results/formula-phase3-audit/png-additional-search.json`。 [第2次時点の棚卸し](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/74201a352538380c2345ef3e985709fa687db14c/docs/formula-analysis-phase2/evidence-inventory.md)

## 中央規約・認定・EAM

中央main `2142ba7f5b03d105547d63f206b7d885c83cc3ff`、tree `41eed6a0fe0f75f600ffc28c0ec7061e177ab51e` を確認。v0.5.0が現行で、明示差分以外はv0.4.0および案件契約を継承する。`GPG-CI-LOG-ACQUISITION` v1.0.0は中央 #74 により2026-12-14 18:48:14 JST発効。公式Run・attemptの一括ログZIPの取得、認定先への保存、全バイト・CRC・実checkout・受領票照合を扱う。現行EAM隔離試作 #75/#76 はopen/Draft。 [中央規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)・[取得標準の発効](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/72#issuecomment-7694391198)・[EAM #75](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/75)・[EAM #76](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/76)

中央 #31 の最新方針では、通常案件で別担当サブエージェントが保存先から新規検証領域へ直接再取得し、独自判定・必要なサイズ・SHA-256・全バイト・形式照合を実施する場合、独立技術照合の根拠とする。別セッションは任意の定期点検で、未確認という事実だけでHOLDの理由にしない。これは中央規約改定方針で、現行規約の改定発効とは分かれている。 [所有者の訂正](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7718353137)

Drive第2号は分類済み非機密一般CI原証拠の指定領域。Math-Art-Lab #75旧Runの原物3件は案件別承認あり。今回の #83／#86の配布ZIP・ローカル測定原物に適用できる受領先・分類確定票・容量・保全実施承認の公開根拠は確認できなかった。GitHub API上の当該二つの固定HEADの公式Actions実行・check runは各0件。第3次の開発承認も正式保存の実行を含む案件別承認とは区別する。 [現行認定台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/registry.md)・[旧 #75のケース](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[第3次承認範囲](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7714870234)

**正式長期保全はHOLD。** 再開時は対象・証拠種別・分類、適格な保存先と容量、保持期間と責任、保存操作の承認、直接再取得・復元・受領票を結び付ける。第3次でも試験ごとに新規出力を使い、旧版の原物・納品物を保持する。本人用原票がGit管理外であることを確認する。
