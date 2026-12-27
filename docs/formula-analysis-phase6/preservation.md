# 工程CE　現行規約、先行配布、原証拠

2026-12-17 JST、ギャラリアのWindowsローカルWORK。統括 `/root`、調査 `/root/audit`。現行規約はGitHub CLI 2.96.0、配布バイトはPython 3.14.7で読み戻した。

## 固定配布の読戻し

| 版 | HTMLサイズ・SHA-256 | ZIPサイズ・SHA-256 | 展開／添付原票 |
| --- | --- | --- | --- |
| [第1次 #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) | 112,301 B、`9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85` | 112,533 B、`c341f8f29d8012334221c8dbf4ab31e53b6a89b1fefff2021a5047d66c1a7ce6` | 25/25、12/12 |
| [第2次 #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86) | 220,569 B、`34ae13ab848b36cf49b7194d84b6804ffc2b3960a89cb00e5c511337c08455ab` | 228,284 B、`a842dba3c0456893ceec8c0766367e9f406d332234ece4dbaeabd1bf825e5051` | 59/59、27/27 |
| [第3次 #87](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87) | 276,011 B、`0db3a97f0d209279ab1c5311c91d529ebf8ad7b929a452fb2d21ddfcb6adffdd` | 311,316 B、`3ab0ac88baebc18f490ea629bc8882cd350ae679f069ea41b59730da75f0e335` | 79/79、48/48 |
| [第4次 #88](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88) | 325,360 B、`7a86a77daf0fa5ca8a3aedb6107511dbc6a78b2366ef5ee0d30fb5ec1e07b995` | 647,030 B、`f1fef5e992ed9a6f0585d02c832bda656b2beb335296731c338fac61d06b56a6` | 107/107、151/151 |
| [第5次 #89](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/89) | 404,827 B、`0f87715c3e671f27f5f1a566710f18819265491a80f06e81f44fb72013dcac86` | 1,081,710 B、`bb38398c0321af57d4fe945f2620db86701d7c2d8191052c9fdaa3c11d681f45` | 146/146、264/264 |

デスクトップと作業域控えにあるZIP・HTMLの全バイトおよび各版の目録が一致。ZIPのCRC、パスの安全性・重複、展開済みファイル416/416と既設 `Studio` を照合し、添付研究原票502/502をサイズ・SHA-256で再読戻しした。本人用原票は `test-results/formula-phase6-audit/desktop-readback-five.json`。版別の起動・端末操作は [所有者試験票](qualification.md) で確認する。

2026-12-13 21:00–21:02 JSTの第1次Chromium 3画像（1280、375、390幅）は既知位置で次走が上書きした。第4次の探索では同名21件中、初回時間帯の画像は0件。第6次はその範囲に第4・5次デスクトップ配布を追加して再探索し、同名21件、初回時間帯0件、読み取り不能0件。初回Chromiumの個票・実行ログと初回WebKitの3画像は残存する。本人用探索票は `test-results/formula-phase6-audit/initial-png-search.txt.json`。別名・別媒体・バックアップの所在は **UNKNOWN**。新しい試行は別IDと別出力を割り当てる。 [第4次の探索範囲](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce/docs/formula-analysis-phase4/preservation.md)

## 発効規約と案件の状態

- 中央main `2142ba7f5b03d105547d63f206b7d885c83cc3ff`、tree `41eed6a0fe0f75f600ffc28c0ec7061e177ab51e`。現行はv0.5.0、継承v0.4.0と案件契約。取得標準 `GPG-CI-LOG-ACQUISITION` v1.0.0は中央 #74の統合（2026-12-14 18:48:14 JST）を根拠とし、公式Run・attemptの原ZIPを一括取得し保管・読戻し・受領する。 [現行規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/policy.md)・[取得標準](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/operations/EAM-25-Acquisition-Standard.md)・[統合 #74](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/74)
- EAM #81、#82、#83、#85はopen/Draft。第30次 #85の先端 `1ed86107fcfcbccfc51e4fc3ac00c628d8e906f4` はPRIM読取り監査と段階的受入の研究案。#31の中央方針では別担当の実保存先からの直接再取得と独自バイト・形式照合を通常研究の根拠とし、別セッションの定期点検は任意。各案件に適用する正式条項は発効版で確認する。 [EAM #81](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/81)・[EAM #82](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/82)・[EAM #83](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/83)・[EAM #85](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/85)・[中央方針](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7718353137)
- Drive第2号の認定対象は指定領域の非機密一般CI原証拠。Math-Art-Lab #75旧Runでは3原物の案件受領が成立。現行版の配布ZIPやローカル原票は案件別分類、適格先、保存承認、容量・保持と直接再取得の受領票が未確認。ローカル同一性 **PASS**、正式長期保全 **HOLD**。 [認定台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/2142ba7f5b03d105547d63f206b7d885c83cc3ff/docs/v0.5.0/registry.md)・[旧Run受領](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[第6次の承認](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/89#pullrequestreview-6381197527)
- #89の固定実装／レビュー追加先端はActions Runs、check runsとも各0件を取得。正式CIは **HOLD**。開始前に候補版のHEAD/tree、固定実checkout、workflowの対象分岐・公開条件、重複Run、時間・費用・使用量と停止条件、キャッシュ・Artifact・保存容量、公式Run/attempt原ログの取得、分類・認定保存先・保持期間・案件別承認を確認する。main向けPages workflowをローカル回帰の結果と区別する。 [固定Pages workflow](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[Actions調査先](https://github.com/tetsujisugimori-coder/github-actions-reliability-lab/issues/2)
