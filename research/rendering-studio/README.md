# 数式アート演出工房 / 第2次研究

単位円、直線、バラ曲線、リサージュ曲線、螺旋を、同じ座標から墨、金糸、金属、彩硝子、星雲に描き分ける。左の基準表示と右の演出を比較できる。第020〜023作の原版モデルを用いた隔離研究版と、Blenderで作った《光輪》を収録した。

## 開く

このディレクトリで Node.js 24 を使う。工房を開くための npm インストールは不要。

```powershell
node tools/serve.mjs
```

起動後に `http://127.0.0.1:4176/` を開く。[比較工房](index.html)・[L0〜L4 の匿名評価](review.html)・[iPhone実機試験票](iphone.html)。動画と制作データは [media](media/) にある。GitHubから受け取る場合は固定コミットのZIPを展開し、`research/rendering-studio` に移動して同じコマンドを実行する。

| 比較条件 | 同一単位円の演出版 | 応用作品 |
|---|---|---|
| 墨・和紙 | [適用前後](evidence/chromium-02/compare-circle-ink.png) | [《墨の環》](media/circle-ink.png) |
| 金糸・織り目 | [適用前後](evidence/chromium-02/compare-circle-silk.png) | [《夜の織り目》](media/lissajous-silk.png) |
| 研磨した金 | [適用前後](evidence/chromium-02/compare-circle-gold.png) | [《三弁金工》](media/rose-gold.png) |
| 彩硝子 | [適用前後](evidence/chromium-02/compare-circle-glass.png) | [《光の窓》](media/lissajous-glass.png) |
| 星雲 | [適用前後](evidence/chromium-02/compare-circle-cosmic.png) | [《素数の夜》](media/sky-cosmic.png) |

制作データは [《光輪》.blend](media/aureole.blend)、動画は [第一幕・成長](media/aureole-growth.mp4) と [第二幕・反射](media/aureole-reflection.mp4)。強度、背景、照明、効果の順序は [設定JSON](settings/) として再利用できる。

## 工房の操作

素材・描画方式・材質を選ぶ。右側の材質は強度、背景、照明を調節できる。「一つだけ試す」で効果を単独適用し、「追加」と上下ボタンで重ね順を変える。021では発光、光芒、周辺減光を選べる。再生時は素数の点だけを順に照らす。SVG選択時はSVG保存も表示する。PNGは右側の640×640画素を出力する。設定JSONはスキーマとプリセットの版を持ち、型、識別子、範囲、対応素材、重複、サイズを読み込み前に検証する。設定はローカルで読み込み、ファイルを外部に送信しない。

起動時は静止。動き軽減が有効なら再生は止まる。タブを隠した場合も再生を止め、復帰後は再開ボタンで操作する。WebGLの初期化に失敗した場合や稼働中にコンテキストを失った場合、右下に理由を表示し、直ちにCanvas 2Dへ切り替える。WebGLを再選択すると初期化を試せる。

## 材質と描画方式

| 材質 | Canvas 2D | SVG | WebGL / Blender |
|---|---|---|---|
| Sumi Ink | 筆圧に連動した分節幅、半透明のにじみ、粒状の乾き、決定論的な和紙繊維 | 幅を変えた区間とぼかし、紙目の繰り返しパターン | WebGLではCanvas板を表示。Blenderの墨は第1次研究に収録 |
| Gold Thread | 接線から刺し目方向を計算し、照明と糸の角度で反射を変える。背景は経糸・緯糸 | 線上の糸目、平面の織り目、方向性勾配 | WebGLではCanvas板を表示。絹糸の物理反射は未測定 |
| Polished Gold | 暗部と高輝度部からなる反射帯、法線から求める縁の反射、影 | 反射を勾配と二重線で近似 | Blenderでは金属BSDF、粗さのアニメーション、微細な凹凸と複数の面光源 |
| Stained Glass | 色面、暗い縁、透過を思わせる線の明暗 | 双方向の光沢を勾配にしたベクトル図版 | WebGLで曲線マスク内の背景をRGB別にずらす。Blenderで透過と屈折率1.46 |
| Cosmic | 星の温度色、素数だけを強調、星雲状の低周波背景 | 素数と背景の明度差を保った図版 | WebGLではCanvas板を表示 |

色替えだけの比較と区別して、上表に幅、材質構造、反射、屈折の適用箇所を記載した。画面上の屈折は背景を使う疑似光学。Blenderの立体は投影上のバラ曲線に `z = 0.21 sin(3t)` 相当の奥行きを加え、チューブの半径を与える。ブラウザー版の色・筆跡・残像・背景変更は数学データを保ち、画素上の見かけを変える。絵具・石木陶・有機体・ホログラムの第2次研究は未制作。

第1次の [プラグイン台帳](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/c7b67ecac492a3590cc50c8476226bfbf3e6eadf/research/rendering-lab/PLUGINS.md) を引き継いだ。p5.js 1.11.11（LGPL-2.1）、Paper.js 0.12.18・Rough.js 4.6.6・Three.js r180・PixiJS 8.13.2およびFilters 6.1.5（MIT）、postprocessing 6.38.0（Zlib）は固定第1次ビルドをRで再計測する。工房の配布ランタイムは標準Web APIとGLSLを使用。Blender 4.5.17 LTSは外部アドオンなしで制作データを再生成できる。第1次のBrushstroke Tools、Ucupaint、Freestyle、Grease Pencil、Compositorの原票はPR #70にある。工房から各ライブラリや実行ファイルを再配布せず、課金サービスにも作品データを転送していない。

## 隔離転用版

同一素材の左側が教材向け基準表示。研究版の比較には原版の純粋な計算を使用し、元の実装・解説・公開設定は差分の外に置いた。研究版が提供する教材と操作は次の表の範囲。

| 原版 | 研究版と操作 | 数学の対応 |
|---|---|---|
| 020 無限に咲く円の花 | [《接円の宝冠》](index.html?shape=bloom&preset=gold)・[PNG](media/bloom-gold.png)、四つの種 | `buildBloom` 深さ2。接円の幾何を保持 |
| 021 素数の星図 | [《素数の夜》](index.html?shape=sky&preset=cosmic)・[PNG](media/sky-cosmic.png)、極座標／ウラム螺旋 | `createPrimeDataset` と `createPrimeLayout`。装飾粒子を描かず素数と一般点を区別 |
| 022 曲線の織り機 | [《金糸の弧》](index.html?shape=loom&preset=silk)・[PNG](media/loom-silk.png)、3形状 | `constructBezier`。四つの制御点と制御多角形を表示 |
| 023 円の鏡 | [《硝子の鏡》](index.html?shape=mirror&preset=glass)・[PNG](media/mirror-glass.png)、原像の中心2条件 | `invertPoint`。基準円・原像・反転像を同一縮尺で表示 |

投影と描画は分離し、原版から持ってきた数値を小数8桁に丸めたオフライン用データを使う。操作は上表に挙げた比較条件を対象とする。スクリーンリーダーでの実機評価と元教材の全機能同等性は未試験。

## 共通描画基盤

`geometry.mjs` は数学標本を `paths`／`points` として返す。`project` は640画素、1座標単位222画素、正のyを上とする一様投影。`presets.mjs` が材質、背景、照明、効果列、対応出力と制約を持つ。`paint.mjs` がCanvas材質と合成、`adapters.mjs` がSVG生成とGL資源、`studio.mjs` が時刻、操作、出力、復旧を担当する。背景と材質のCanvas板は設定変更時にキャッシュし、再生中は効果と描画を更新する。WebGLは一つのコンテキストを使い、離脱・方式切替でバッファ、テクスチャ、プログラムを解放する。iPhoneの履歴キャッシュ用には退避時に再生を停止し、復元可能なコンテキストを保持する。

Blenderは曲線と標本条件を共有し、処理系固有のGeometry Nodes・BSDF・カメラ・面光源は `.blend` 側に保持する。現段階では既存作品への共通基盤の適用や既存描画部の移行は行わない。数理と設定の単体試験は次のコマンドで再現する。

```powershell
node --test research/rendering-studio/tools/studio.test.mjs
node research/rendering-studio/tools/transfer-data.mjs
node research/rendering-studio/tools/preset-catalog.mjs
```

## Blenderを再生成する

作業ディレクトリは工房のルート。`output` は任意の新規出力先。描画はフレームが完成するたびに原票を追記する。再実行時は完成済みPNGを読み飛ばす。同じディレクトリの描画エンジンを途中で変更すると原票が混在するため、CPUと比較する場合は別の出力先を使う。

```powershell
blender -b --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python blender/studio.py -- build output
blender -b output/aureole.blend --disable-autoexec --offline-mode --python-exit-code 1 --python blender/studio.py -- render output --engine OPTIX
blender -b --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python blender/studio.py -- encode output
blender -b output/aureole.blend --disable-autoexec --offline-mode --python-exit-code 1 --python blender/studio.py -- readback output
```

1–80フレームは曲線の成長、81–160は定点からカメラを回り込ませ、面光源の出力と金属の粗さを変える。各640×400・16fps・5秒、無音。元のバラ曲線721点、金の曲線、硝子の円環、ノード、照明、カメラ、キーフレームを編集できる。

## iPhone実機試験 STUDIO-S-01

同じWi-Fiを使用し、Windows側で `node tools/serve.mjs 0.0.0.0 4176` を実行する。コンソールに表示される `http://〈PCのLAN IPv4〉:4176/iphone.html` をiPhone Safariのアドレス欄に入力する。画面を開けない場合は両機の接続先、Windowsファイアウォールの許可範囲、Wi-Fiのクライアント分離を所有者が確認する。試験を終えたらPCの端末で Ctrl+C。LAN外へポートを開放する必要はない。

[試験票](iphone.html)のS01〜S10に従って結果を記入し、`STUDIO-S-01-owner.json` と各描画方式画面から `STUDIO-S-01-events.json` を保存する。物理tap/dragと自動入力、`pageshow.persisted` と単なる履歴再読込みを区別する。端末の電池残量は開始／終了時の手入力。端末温度を計器で測定していなければNOT_MEASURED。画像・JSONを開き直し、必要なら確認画面を添付する。手順はLoading-museumの信頼済み入力、イベント列、独立した操作原票の収集契約を再利用した。 [Loading-museum #73](https://github.com/tetsujisugimori-coder/Loading-museum/issues/73)

## 原票と再現

テスト用のPlaywright依存を利用する場合、リポジトリルートで `npm ci` と `npx playwright install chromium webkit` を実行できる。工房のHTML閲覧には不要。別の同版インストールを利用する場合は `STUDIO_PLAYWRIGHT` にパッケージへの絶対パスを指定できる。テストでは毎回新規出力先を用意する。

```powershell
node research/rendering-studio/tools/capture.mjs results-chromium hardware
node research/rendering-studio/tools/capture.mjs results-webkit webkit
node research/rendering-studio/tools/long-run.mjs results-long hardware 5,15,30
node research/rendering-studio/tools/benchmark.mjs results-bench <第1次のdist> hardware,preferred,software,webkit
```

[判定・作業ログ](STATUS.md)に環境、計測、正式CI、証拠保全、残件を記録する。[原票目録](evidence/manifest.json)は配布ファイルの同一性照合に使う。GitHubの固定リビジョンへの掲載、同一主体の再取得、承認済み長期保全と独立再取得は別の記録とする。
