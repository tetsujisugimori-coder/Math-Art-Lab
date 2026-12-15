# 合成曲線の描画経路と Linux での再測定

`render-study.mjs` は同じ合成数式を六つの経路へ渡す。作品の描画データ、数式インスペクター、逆引き、作品の色彩や塗りは含まない。式は 100、500、1,000、5,000、10,000 件で、各数式は 8 線分。17 件に 1 件が時刻で移動する。画面は 960 × 540、DPR 1。`render-kernel.mjs` の限定 AST を CPU の評価関数と GLSL 頂点式へ展開する。ユーザーの編集文字列はシェーダーに渡らない。

| 経路 | CPU での処理 | フレームごとに渡すデータ |
| --- | --- | --- |
| `main-canvas` | メインスレッドで式を評価し Canvas 2D に線を描く | アプリからの明示転送なし |
| `cpu-vertices` | メインスレッドで式を評価 | WebGL2 へ `128 × 数式数` バイトの座標 |
| `worker-coordinates` | Worker が再利用バッファーに座標を記録 | Worker とメインの往復に `256 × 数式数`、WebGL2 へ `128 × 数式数` バイト |
| `worker-offscreen` | Worker で式を評価し、移譲済み OffscreenCanvas に Canvas 2D 描画 | 初回のキャンバス移譲。各フレームに指示と ACK |
| `vertex-direct` | 起動時に定数属性を送る。頂点シェーダーで数式を評価 | 初回は `192 × 数式数`、フレーム単位は 4 バイトの位相 |
| `cpu-raster` | メインスレッドで Canvas 2D に線を描く | WebGL2 に 960 × 540 × 4 バイトの論理 RGBA テクスチャ |

バイト数は明示した論理ペイロード。ブラウザー内のコピー回数、GPU メモリ、ドライバーの DMA 量は未計測。`worker-coordinates` は送った直後に元バッファーが detach されたことを確認する。`worker-offscreen` は描画後のインクを Worker 側で検査する。通常試行の `routeReturnMs` はメインでの処理・転送を含む ACK または描画コマンド発行まで。GPU 完了時刻として解釈しない。`rafMs` は連続したフレームコールバックの間隔で、目安を 33.3 ms とする。CDP のヒープはページの JS 値で、Worker 全体や GPU の使用量は含めない。6 枚のウォームアップは分布に含めない。各ケースは新規ページで、ルートの最初の位置を規模・反復ごとに回す。

頂点直接評価の対照は WebGL2 Transform Feedback で 6 位相の実頂点を読み取り、同じ AST の CPU 評価および AST を経由しない倍精度閉形式と比較する。各座標の許容差はクリップ座標で 0.000002。線幅、GPU/ソフトウェアレンダラー、Worker の WebGL2/Canvas 2D 可否を原票へ出す。純粋 WebGL 線には Canvas や SVG の太線・塗り・重なりと同じ表示品質を仮定しない。

## Windows の実行

```powershell
$env:FORMULA_CHROMIUM_ARGS = '["--enable-unsafe-swiftshader"]'
node docs/formula-analysis-phase4/render-study.mjs test-results/formula-phase4-verify/renderer-windows-new
```

`FORMULA_CHROMIUM_ARGS` はこの候補でソフトウェア経路を利用できるようにする引数。GPU 実機で経路を確認するときは外し、起動したプロセスが報告した `capabilities.renderer` を照合する。`FORMULA_COUNTS`、`FORMULA_METHODS` で部分実行、`FORMULA_FRAMES` で各ケースの標本数、`FORMULA_SECONDS` と `FORMULA_REPEATS` で長時間の反復を指定できる。`FORMULA_SCREENSHOTS=1` でキャンバスのスクリーンショットを保存する。スクリーンショットは計測区間外。

## 承認済み Linux RTX での再測定

固定ソースを取得し、Node・依存の固定ファイル・OS・GPU ドライバー・ブラウザーを記録する。既存 Linux 作業環境の依存が利用できる場合は `npm ci` と `npx playwright install chromium` でブラウザーを準備する。`sudo` が必要な OS 依存の追加は実行環境の管理者が行う。対象機が利用可能で GPU ドライバーが機能していることを `nvidia-smi` で先に確認する。表示サーバーを利用できる Linux デスクトップでは `FORMULA_HEADFUL=1` を使用できる。出力先は試行ごとに新しく用意する。

```bash
out=test-results/formula-phase4-verify/renderer-linux-rtx-new
mkdir -p "$out"
nvidia-smi --query-gpu=name,uuid,driver_version,memory.total --format=csv > "$out/gpu-identity.csv"
FORMULA_HEADFUL=1 FORMULA_REPEATS=3 FORMULA_FRAMES=120 \
  node docs/formula-analysis-phase4/render-study.mjs "$out"
```

`render-study.json` の `capabilities.renderer`、`vendor`、`browserVersion` を `gpu-identity.csv` と照合する。ソフトウェア描画や GPU 名を取得できない状態は別に記録する。ウィンドウを表示できないホストでは別の出力先でヘッドレスも比較できる。`nvidia-smi` の一覧に搭載 GPU が出るだけではブラウザーのレンダラーを実証できない。GPU 使用率を計測した場合は計測窓とサンプリング周期を記録し、フレームの p95 と別に報告する。

## 第3次固定版の反例

`phase3-counterexamples.mjs` に第3次ZIPから展開した `Studio` と新しい出力先を渡す。固定 HTML の SHA-256 と HEAD/tree を確認し、描画・解析の時刻、解析チケット、狭い一時変化、要素の半透明合成、クリック候補の五つを正常対照と比較する。狭い変化はローカルで構造化 AST を二式だけ足した試験ページを使用する。固定 HTML と固定モジュールには書き込まない。

```powershell
node docs/formula-analysis-phase4/phase3-counterexamples.mjs `
  test-results/formula-phase3/formula-analysis-phase3-8b147127fb2e/Studio `
  test-results/formula-phase4-verify/az-new
```
