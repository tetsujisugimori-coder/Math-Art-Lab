# 第1次開発の実行記録

## 対象

Issue #82。GitHub実取得の比較基点は main `5e5825e4ed5750812de3a210cd9ce3307b4b457c`、tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba`。ローカルの割当worktreeは開始時点で detached `9167e97`。既存のGitメタデータは読み取り専用だったため、対象mainのtreeを親に、専用研究ブランチへ新規パスだけを提出する方針とした。

先行PRは #75 → #76 → #78 → #77 の積み上げ。#79 は #77 の保存・来歴対策、#80 は #78 のCI・媒体対策、#81 は #79 を基点にした第4次。7件は 2026-12-13 JST の API 照会で open/Draft、未マージ。PR #77の再納品では既存ZIPを展開し、Edge起動が記録済み。今回の展示は先行PRの差分を取り込まず、猫・蛙に使われた同一blobを元に数式データを抽出した。本件の提出に対して正式CIと長期保全はHOLD。詳細は [台帳](source-audit.md)・[保全調査](review-delivery.md)。

## 作業主体

2026-12-13 20:40 JSTからギャラリアのCodexローカルWORKで実施。Windows NT 10.0.26300.0、PowerShell 5.1.26100.10248、Codex CLI 0.177.3、Node.js 24.20.0、Git 2.53.0.windows.1、GitHub CLI 2.96.0。

| 主体と委任 | 作業 | 主な記録 |
| --- | --- | --- |
| 統括担当 | UI、式評価器、タイムライン、編集、性能計測、版固定、納品 | スタジオのソース、ベンチマーク、提出PR・Issue |
| ソース調査担当 | 工程A、現行中央規約、iPhone試験票 | [台帳](source-audit.md)、[納品と保全](review-delivery.md)、[iPhone仕様](iphone-spec.md) |
| 数理実装担当 | 作品データ、固定元との実座標照合 | [作品データ](../../research/formula-analysis/works.js)、[モデル照合結果](legacy-model-evidence.json) |
| 技術審査担当 | 別計算の期待値、負対照、Windowsブラウザー操作と先行工房のスモーク | [独立座標試験](independent-math.test.mjs)、[ブラウザー試験](independent-browser.mjs)、[先行工房スモーク](predecessor-smoke.mjs) |

3担当は統括から別Codexセッションに委任。同一PC、同一ワークスペースと同一モデルで、別担当が検証経路を実行した。Windows Edge・Chromium・WebKitにはローカルPlaywright 1.58.2を使用。Codex CloudおよびWork Cloudでの実行記録はない。

## 数理検証

- 数理実装担当は #77 固定元の animals.mjs と geometry.mjs のGit blobを照合したうえで、各作品10時点・2設定でスタイル・描画順・可視性と120,040標本点を比較した。最大座標差 `1.7053025658242404e-13`。許容 `2e-10`。 [比較原票](legacy-model-evidence.json)
- 技術審査担当は De Casteljau 法と楕円の軸の回転、蛙の重心と親変換の別計算を使用した。猫の0→1.776秒は `opening 1 → 0.06`。蛙の0→1.82秒は胴の局所始点 `(-90, 6)` 一定、描画始点が `(284.62128515769837, 190.06211592674657)` に移る。固定元と各作品8位相の既定座標47,144標本点を照合した。 [独立した期待値](independent-oracle.mjs)
- 作品の入力係数、入力式、定義域、時刻による実効値、親行列、可視性の検査を再現できる。カメラ対照はSVGの viewBox と同じ曲線パスを検証する。実機票と版の識別子は [iPhone試験仕様](iphone-spec.md)。

## 再現

```text
node --test docs/formula-analysis/independent-math.test.mjs
node docs/formula-analysis/check-legacy-model.mjs <PR-77の既存workshop展開先>
node docs/formula-analysis/independent-browser.mjs <プレビューURLまたは配布HTMLのfile URL> <証拠ディレクトリ>
node docs/formula-analysis/benchmark.mjs http://127.0.0.1:4182/ <測定結果JSON>
```

固定版の配布ハッシュ、操作試験、性能実測、審査結論は提出PRの最終記録と対にする。iPhone実機・VoiceOver・外部配信・長期保全先からの独立再取得は、個別の実測を要する。
