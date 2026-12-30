# 数式浮世絵工房 第1次開発・検証記録

## A・I・J　判定とGitHub

**全体 PARTIAL。** 7作品と Windows 確認版を制作した。本番への受入は正式CI、独立技術審査と長期保全の判定に従う。提出版の HEAD・tree、CI と受入の更新は [Issue #74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74) に記録する。

- リモート main の HEAD `5e5825e4ed5750812de3a210cd9ce3307b4b457c`、tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba` を起点にした。ローカル main は fetch 後27コミット後方だった。作業は専用ブランチ `research/mathematical-ukiyoe-studio`。
- [PR #70](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/70) と [PR #73](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/73) は Draft・未統合。#73 の固定 HEAD `f6ea7819cf71ab17ec916a5ad708deb0f084dfb9`、tree `3fba39b9dbeebc6e7673d40c67fafdd6705fed08` の独立限定確認は成立済み。Windows WebKit の動画2件 FAIL、正式CI・長期保全・iPhone実機・実BFCacheの未確認を継承する。[独立確認記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/73#issuecomment-7545025467)
- [Issue #68](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/68) の第024作は黄金角の原理・鑑賞体験の重複で HOLD。北斎研究の7作品は研究IDを使用する。既存 [Issue #69](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/69)・[Issue #72](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/72) は描画・演出技術の別案件。

## B　工程 A〜O

| 工程 | 確認結果 |
| --- | --- |
| A | リモートの refs、Issue・PR、差分、中央規約を照合。既存案件の受入は HOLD。 |
| B | 陽関数・直接解ける陰関数・媒介曲線・不等式、座標変換と重ね順を共通実装。描画入力は数値・列挙値に限定。 |
| C | 赤富士の非対称稜線、雲、樹海、雪。3精細度。 |
| D | 『北斎漫画』の反った背、耳、脚、ひげ、尾。目と尾を動かせる。 |
| E | 同一の顔で六つの連続表情と左右差。 |
| F | 蛙の待機・沈み込み・跳躍・着地。重心軌道の切替。 |
| G | 巻く胴、波頭、三艘、飛沫、富士。3精細度と小さな動き。 |
| H | 菅笠の踊り手と着物。体と袖・裾の係数を個別に操作。 |
| I | 『百物語』の蚊帳、念珠、眼窩、顎・手を制作。 |
| J | 完成、座標・数式、組立、編集の4モード。要素単位の表示、曲線の追加・削除・復元。 |
| K | 赤富士・浪裏で純粋画と和紙・色調版を比較。演出研究 #73 への導線。 |
| L | 同じ標本列で Canvas 2D と SVG を実測。他方式は既存記録か未検証。 |
| M | 7作品、分類、原典・精細度・演出比較付きの独立展示。 |
| N | Windowsの数理・ブラウザー・本番経路の試験、画像・動画・ZIP・目録を作成。正式CI・独立審査・長期保全はIssueに追記。 |
| O | Windows確認版を提出。受入と Pages 公開は条件成立後に判断。 |

## C・D　作品と制作者の美術評価

実装担当が PC・携帯幅の画像を視認した。原画は比較欄の独立した要素に置き、作品画は座標評価で描いた。

| 作品 | 表現上の到達点と限界 | PC／携帯幅 |
| --- | --- | --- |
| 赤富士 | 赤い山面、左の長い裾と短い右斜面、白雲。高精細は雪と樹冠を増やすぶん輪郭の簡潔さが減る。 | [PC](evidence/fuji-pc.png)・[携帯](evidence/fuji-mobile.png) |
| 弧を描く猫 | 背と尾の弧、前後の脚、細いひげ。猫の体色と余白は独自構成。尾と目の変化を調整できる。 | [PC](evidence/cat-pc.png)・[携帯](evidence/cat-mobile.png) |
| 百面相 | 髷と頬の輪郭を維持し、口・目が連続変形する。困惑は主に左右差に現れる。 | [PC](evidence/faces-pc.png)・[携帯](evidence/faces-mobile.png) |
| 跳ねる蛙 | 畳んだ後脚と広い指。余白を滞空に使い、着地の沈み込みまで追える。関節を制御点から近似する。 | [PC](evidence/frog-pc.png)・[携帯](evidence/frog-mobile.png)・[動画](evidence/frog-motion.webm) |
| 神奈川沖浪裏 | 波頭と小富士の大小対比。中精細で縞と船員、高精細で飛沫と小波が増える。原画の細かな砕け方と舟の重なりは抽象化した。 | [PC](evidence/wave-pc.png)・[携帯](evidence/wave-mobile.png) |
| 笠の舞 | 笠・帯・着物・足袋を含む全身。袖が肩より遅れて揺れる。原典の連続ポーズを一人の踊り手に集約した。 | [PC](evidence/dance-pc.png)・[携帯](evidence/dance-mobile.png)・[動画](evidence/dance-motion.webm) |
| 夜の小平二 | 眼窩と歯列、指、蚊帳、念珠で題材を特定できる。月と色面は独自構成で、輪郭を誇張した。 | [PC](evidence/ghost-pc.png)・[携帯](evidence/ghost-mobile.png) |

[統合展示 PC 幅](evidence/studio-pc.png)・[携帯幅](evidence/studio-mobile.png)・[原典・定義・起動手順](README.md)。

## E　精細度と数式

手書き部位は絵ごとの名前付き定義、再利用式はフレームでの固有生成式の文字列。生成曲線・境界はベジェ区間・線分・グラフ・領域境界の合計、描画要素は両レンダラーへ送る開閉曲線の個数。初期値・時刻0で集計。

| 作品 | 精細度 | 手書き部位 | 再利用式 | 曲線・境界 | 描画要素 | 標本点 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 赤富士 | 簡略 | 6 | 7 | 66 | 32 | 2,626 |
| 赤富士 | 中 | 11 | 11 | 138 | 78 | 6,156 |
| 赤富士 | 高 | 13 | 11 | 376 | 244 | 14,752 |
| 弧を描く猫 | 標準 | 9 | 3 | 147 | 86 | 2,553 |
| 百面相 | 標準 | 9 | 4 | 123 | 83 | 2,204 |
| 跳ねる蛙 | 標準 | 7 | 4 | 143 | 98 | 3,340 |
| 神奈川沖浪裏 | 簡略 | 13 | 7 | 193 | 77 | 4,496 |
| 神奈川沖浪裏 | 中 | 15 | 8 | 350 | 159 | 7,954 |
| 神奈川沖浪裏 | 高 | 16 | 8 | 513 | 304 | 12,557 |
| 笠の舞 | 標準 | 7 | 3 | 131 | 84 | 1,814 |
| 夜の小平二 | 標準 | 8 | 6 | 235 | 160 | 5,623 |

[赤富士 3段階](evidence/fuji-levels.png)・[浪裏 3段階](evidence/wave-levels.png)。既存022と三次ベジェを共有する。022は制御点と補間を観察する織り模様で、この研究では具体的な人物・動物・風景を数式で描き、部位を組み立てる。作品台帳の001〜023について、題材と鑑賞体験の組み合わせに実質重複は見つからなかった。

## F・G　演出と描画技術

[赤富士の純粋画・演出版](evidence/fuji-effects.png)・[浪裏の純粋画・演出版](evidence/wave-effects.png)。同じ座標に和紙調の繊維・かすれ・色調を重ねた。拡大時は繊維の周期が見える。墨の物理的拡散、実素材と3D照明は今回の実測範囲外。

| 方式 | 今回の観測 |
| --- | --- |
| Canvas 2D | 共通座標列で色面・線・アニメーションを描画。既定表示として PC・携帯幅と Windows WebKit で操作。外部ランタイム依存なし。 |
| SVG | 同じ点列を小数2桁のパスに変換。部位IDへのリンク、格子、選択、拡大に適する。高精細の更新ではこの実装の DOM 交換が負荷となる。外部ランタイム依存なし。 |
| PixiJS、Three.js、WebGL、Blender | [PR #70](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/70)・[PR #73](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/73) の別版の計測・ライセンス記録を参照。同条件計測は未検証。 |
| p5.js、JSXGraph、math.js、描画プラグイン | 未導入・未検証。 |

高精細の浪裏で 70 回、時刻変更から JavaScript の描画命令終了までを計測した。GPU・実表示の時間は含まない。同一ホストで回帰試験が動作しており、絶対性能仕様としては扱わない。

| 環境・幅 | Canvas 2D 中央 / p95 ms | SVG 中央 / p95 ms |
| --- | ---: | ---: |
| Chromium 1365px | 3.6 / 4.9 | 33.3 / 95.3 |
| Chromium 390px | 4.1 / 60.7 | 84.9 / 202.7 |
| Windows WebKit 1365px | 41 / 189 | 56 / 115 |
| Windows WebKit 390px | 38 / 157 | 58 / 109 |

Chromium の DevTools JS ヒープ読取は約6.4〜19.8 MB。ピーク・リーク・GPUメモリは未検証。WebKit のブラウザーメモリは未計測。[測定原票](evidence/render-results.json)

## H　試験・正式CI・独立審査・保全

- Vitest 37ファイル459件 PASS（新作7、既存452）。三次ベジェと陰関数の座標、色面境界、値域交点、係数全端、表示・変更・初期化。型検査込みの Vite 本番ビルド PASS。既存バンドルのサイズ警告あり。
- Windows Chromium／WebKit で新作開発版6/6、本番経路と既存 Pages・022・023 の対象回帰12/12。初回本番は10 PASS・2 FAIL。作品名と原典名の両方に一致した試験指定を完全一致に修正した。[初回Chromium](evidence/production-initial-chromium.png)・[初回WebKit](evidence/production-initial-webkit.png)
- 各作品の画像代替説明、キーボード操作、PC・携帯幅、モードの選択状態、利用者が開始する動きと減速設定を確認。実機iPhoneとスクリーンリーダーの読み上げは NOT_TESTED。
- 正式CIの前提は公開標準 Linux ランナー、Actions 予算内・上限停止 ON、アカウントストレージの含有枠内、重複実行なし。保存先は当該 workflow の GitHub Actions artifact（14日）と公開可の Git 資料。固定コミットと結果は [Issue #74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74)。
- 独立審査の確認対象は数式→描画の座標、主要図形と原画画像の分離、構図・色彩・動作の妥当性、試験と証拠の再取得。ここまでの美術・コード・試験の結果は実装担当の自己確認。
- 中央 [v0.4.0の採用マージ](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/39) を確認した。通常コード・文書・公開配布資料は Git で管理。追加長期保全については [保存先台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/99959fbd2394589a7f99c82fc05c9a702c280dd4/docs/v0.4.0/registry.md) に受入用の有効登録が見つからず、承認済み追加保存・独立再取得は保留。[SHA-256目録](evidence/manifest.json) は `node research/ukiyoe/preserve.mjs` で照合。

## K　実行環境・担当

| 工程 | 主体・環境・ツール |
| --- | --- |
| A・I | Codex 実装担当。ギャラリア Windows NT 10.0.26300.0 x64、PowerShell 5.1.26100.10248、Git for Windows 2.53.0、GitHub CLI 2.96.0、GitHub コネクター。予算の読取は Edge 158.0.4370.61。 |
| B〜M | 同担当・同機。Codex CLI 0.175.0、Node 24.20.0、npm 11.17.0、Vite 7.3.7、Canvas 2D・SVG・CSS、所蔵館とジャパンサーチ。 |
| N | 同担当・同機。Vitest 3.2.7、Playwright Chromium 145.0.7632.6／Windows WebKit 26.0、同梱 FFmpeg、Compress-Archive、Node SHA-256。 |
| O | 受入・マージ・公開は [Issue #74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74) に記録。 |
