# 工程AY　先行3版の固定配布物と原証拠

2026-12-16 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0、Windows PowerShell 5.1、Python 3.14.7で読み戻した。以下の確認は既存の納品・原証拠に対する読み取りです。

## デスクトップ配布の再照合

| 版 | HTMLサイズ・SHA-256 | ZIPサイズ・SHA-256 | ZIP全項目／添付原票 |
| --- | --- | --- | --- |
| [第1次 #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83#issuecomment-7671877506) | 112,301 B、`9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85` | 112,533 B、`c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6` | 項目25/25、原票12/12 |
| [第2次 #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86#issuecomment-7703855649) | 220,569 B、`34ae13ab848b36cf49b7194d84b6804ffc2b3960a89cb00e5c511337c08455ab` | 228,284 B、`a842dba3c0456893ceec8c0766367e9f406d332234ece4dbaeabd1bf825e5051` | 項目59/59、原票27/27 |
| [第3次 #87](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87) | 276,011 B、`0db3a97f0d209279ab1c5311c91d529ebf8ad7b929a452fb2d21ddfcb6adffdd` | 311,316 B、`3ab0ac88baebc18f490ea629bc8882cd350ae679f069ea41b59730da75f0e335` | 項目79/79、原票48/48 |

3版の目録識別値がGitHub固定HEAD/treeと一致。デスクトップのZIPと展開HTMLを同一PC内の作業域控えと全バイト比較して一致。ZIPはCRC全件成功・重複パスなしで、3版それぞれ全ファイルを現在の展開済み`Studio`と比較して一致。添付原票も版別の配布目録に対し全件のサイズ・SHA-256を照合した。専用ショートカット3件の所在を確認した。所有者操作は [版別の空欄票](qualification.md) に分けており、今回は再起動や所有者操作を代理実施していない。本人用原票は `test-results/formula-phase4-audit/delivery-readback-three.json`。

## 初回Chromiumの3画像

第1次の既存main本番選抜で2026-12-13 21:00–21:02 JSTに出力された `chromium-production-1280.png`、`chromium-production-375.png`、`chromium-production-390.png` が対象。同じ名前を使った第2走が既知出力位置を上書きした。第4次では、既知worktree・主checkout・旧worktreeの試験結果、3版のデスクトップ配布フォルダー、Downloadsの範囲を検索。同名21件のパス・サイズ・SHA-256・更新日時を採取し、対象時間帯の候補は0件。初回Chromium個票・実行ログと別ブラウザーWebKitの初回画像3枚は別の原証拠として残る。

判定は **既知位置で上書き済み、探索範囲で未回収、他名・別媒体・バックアップの所在はUNKNOWN**。元の3枚と同定できる証拠が得られたときに再照合する。新規試行は別の出力先を使う。本人用の追加探索票は `test-results/formula-phase4-audit/initial-png-search.json`。 [第3次の棚卸し](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/8b147127fb2e81826235f71095e6c75c176fae20/docs/formula-analysis-phase3/preservation.md)

## 発効規約、運用範囲、承認

- 中央main `2142ba7f5b03d105547d63f206b7d885c83cc3ff`、tree `41eed6a0fe0f75f600ffc28c0ec7061e177ab51e`。v0.5.0と継承するv0.4.0、案件契約が現行。`GPG-CI-LOG-ACQUISITION` v1.0.0は2026-12-14 18:48:14 JSTに発効。対象は公式Run・attemptの一括原ZIPとその受領手続き。正式な試行を承認された場合は、実checkoutと Run/attempt、公式原物の取得・照合・保持・復元を結び付ける。 [規約本文](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)・[取得標準](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/operations/EAM-25-Acquisition-Standard.md)
- EAMの隔離試作中央 #75/#76 はopen/Draft。適用・本番登録・世代管理の正式運用は案件契約で確認する。中央 #31の最新方針では、別担当サブエージェントの保存先からの直接再取得、別作業域での独自バイト・形式照合を独立技術根拠とし、別セッションの定期点検は任意。方針承認が現行規約本文を改定した状態には達していない。別セッション未確認単独を今回のHOLD理由に含めない。 [EAM #75](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/75)・[EAM #76](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/76)・[中央の所有者訂正](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7718353137)
- Drive第2号認定は指定領域の分類確定済み非機密一般CI原証拠。過去のMath-Art-Lab #75旧Runは3件が案件別に正式保全成立した。#83・#86・#87の配布ZIP、ローカルのブラウザー・数理・性能試験記録は今回の案件別分類、適格先、容量・保持、実保存承認と確定受領票が未確認。ローカル複製の同一性はPASS。正式長期保全は **HOLD**。 [認定台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/registry.md)・[既存の#75案件](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[第4次の範囲](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7739271603)

再開時は原物の範囲と機密分類、指定場所の認定版・書込みと読取り主体・容量・保持、実行承認を紐付ける。正式保存後、別担当の実際の保存先からの再取得、バイト・形式照合、復元、受領票を記録する。第4次の原票も既存に上書きせず新しい試行とし、公開記録に本人用領域や認証情報を含めない。
