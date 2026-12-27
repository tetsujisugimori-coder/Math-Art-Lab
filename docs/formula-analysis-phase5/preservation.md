# 工程BO　固定配布と現行保全条件

2026-12-17 JST、ギャラリア／Codex ローカルWORK。担当 `/root/audit`、委任 `/root`。GitHub CLI 2.96.0、PowerShell 5.1、Python 3.14.7で先行4版の固定配布・中央の発効規約を読み戻した。

## 先行4版の配布同一性

| 版 | HTMLサイズ・SHA-256 | ZIPサイズ・SHA-256 | 展開項目／添付原票 |
| --- | --- | --- | --- |
| [第1次 #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) | 112,301 B、`9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85` | 112,533 B、`c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6` | 25/25、12/12 |
| [第2次 #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86) | 220,569 B、`34ae13ab848b36cf49b7194d84b6804ffc2b3960a89cb00e5c511337c08455ab` | 228,284 B、`a842dba3c0456893ceec8c0766367e9f406d332234ece4dbaeabd1bf825e5051` | 59/59、27/27 |
| [第3次 #87](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87) | 276,011 B、`0db3a97f0d209279ab1c5311c91d529ebf8ad7b929a452fb2d21ddfcb6adffdd` | 311,316 B、`3ab0ac88baebc18f490ea629bc8882cd350ae679f069ea41b59730da75f0e335` | 79/79、48/48 |
| [第4次 #88](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88) | 325,360 B、`7a86a77daf0fa5ca8a3aedb6107511dbc6a78b2366ef5ee0d30fb5ec1e07b995` | 647,030 B、`f1fef5e992ed9a6f0585d02c832bda656b2beb335296731c338fac61d06b56a6` | 107/107、151/151 |

版ごとの固定HEAD/treeをGitHubから取得し、配布目録と一致。デスクトップと作業域控えのZIP、HTMLを全バイト比較し、各展開項目のCRCと既設`Studio`の全バイト、添付原票のサイズ・SHA-256をすべて確認した。本人用の再照合票は `test-results/formula-phase5-audit/delivery-readback-four.json`。専用ショートカットの所在確認と、[所有者による版別操作](qualification.md)は個別の記録。今回は所有者操作を代理実施していない。

第1次の既存main本番試験で上書きされた初回Chromium画像3枚は、第4次で既知の試験結果と当時の3版配布、Downloadsを探索しても元画像は未回収。既知位置で第2走が同名を上書きし、初回の終了個票・実行ログおよび別ブラウザーの画像3枚は残存した。未探索の別名・媒体・バックアップの所在は **UNKNOWN**。今回の第5次は過去の探索原票と版別配布の照合を継承した。 [第4次の探索範囲](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce/docs/formula-analysis-phase4/preservation.md)

## 現行規約と長期保全の状態

- 中央main `2142ba7f5b03d105547d63f206b7d885c83cc3ff`、tree `41eed6a0fe0f75f600ffc28c0ec7061e177ab51e`。現行規約はv0.5.0、継承範囲でv0.4.0と案件契約を適用。`GPG-CI-LOG-ACQUISITION` v1.0.0は中央 #74が2026-12-14 18:48:14 JSTに統合され、公式Run・attemptの一括ログ原ZIPの取得・照合・保持・受領を規定する。 [現行規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)・[取得標準](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/operations/EAM-25-Acquisition-Standard.md)・[発効記録](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/72#issuecomment-7694391198)
- EAMの現行調査では中央 #81（受入判定・物理基盤・簡素化）、#82（永続更新の隔離検証）、#83（復旧待ちと全世代の照合）がいずれもopen/Draft。中央の所有者方針により通常案件の別セッション照合は任意の定期点検項目。別担当による実保存先からの直接再取得と独自バイト・形式照合、当該案件の分類・保持・受領条件を記録する。現行規約の正式発効とは区別する。 [EAM #81](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/81)・[EAM #82](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/82)・[EAM #83](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/83)・[中央方針](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7718353137)
- Drive第2号の現行認定は指定領域の非機密一般CI原物。Math-Art-Lab #75旧Runの3原物の案件別保全記録を確認。今回の先行4版および第5次の配布ZIP・ローカル原票について、分類・認定領域・容量・保持期限・実保存承認・直接再取得の受領票が未確認。ローカル同一性 **PASS**、正式長期保全 **HOLD**。 [認定台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/registry.md)・[過去の案件受領](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[第5次承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7748612062)

再開時は試行IDと固定版、原物の範囲、適用認定と保存先、容量・保持・実行承認、保存後の直接再取得と復元・受領票を結び付ける。共同研究の公開資料には保存先の実値と本人用原票を載せない。第4次workerのCPU標本、固定文書、提出記録の同一性・時系列は [工程BN](timeout.md) に記載した。
