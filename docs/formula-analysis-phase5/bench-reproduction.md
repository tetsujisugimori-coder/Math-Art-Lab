# 描画・解析性能の測定手順

`bench-integrated.mjs` は確認版を通常の画面から操作し、合成式100、500、1,000、5,000、10,000件を再生する。描画・解析の発行間隔、作品時間での解析の遅れ、ページのJSヒープ、CDPのメインタスク・スクリプト・レイアウト時間、全論理CPUの稼働割合を保存する。ブラウザーの描画スレッドとGPU処理は別の計測点とする。発行のp95目標は33.3 ms。再生が継続した場合にも目標達成を個別に記録する。

```powershell
$edition = (Resolve-Path 'Studio/Formula-Analysis-Studio.html').Path
$url = ([uri]$edition).AbsoluteUri
$env:FORMULA_EXPECT_HEAD = '<固定HEAD>'
$env:FORMULA_EXPECT_TREE = '<固定tree>'
$env:FORMULA_EXPECT_HTML = '<固定HTML SHA-256>'
node docs/formula-analysis-phase5/bench-integrated.mjs $url test-results/phase5-short-new
$env:FORMULA_COUNTS = '5000'
$env:FORMULA_DURATION_MS = '60000'
$env:FORMULA_REPEATS = '2'
node docs/formula-analysis-phase5/bench-integrated.mjs $url test-results/phase5-60s-new
```

`FORMULA_SESSION_STATES` は `fresh-browser`、`fresh-context`、`warm-page` をカンマ区切りで選ぶ。既定は同一ブラウザープロセス内の新しいコンテキスト。`FORMULA_MODES` は確認版の描画・解析モードを指定し、既定は `focus`。`FORMULA_PROFILE=1` の試行はCPUプロファイラーの計測負荷が加わるため、固定条件の通常実測と別の出力先に記録する。CPUの分類は近い名前のスタックを座標、式、描画、差分、UI、GCに対応付けた集計で、未分類とページ外の制約も残る。ブラウザー全体やWorkerのCPU時間と比較するときは同じ母集団とみなさない。

`bench-gpu.mjs` は同じ構造化AST・同じ線分を、メインCanvas、CPU座標からWebGL、Worker座標転送、Worker Offscreen 2D、頂点直接式評価、ラスタ合成、Worker Offscreen WebGLのCPU座標、Worker Offscreen WebGLの頂点式評価の8経路で比較する。DPR 1と2で、CSS 960×540、バッファー960×540と1920×1080。線幅は1デバイス画素を比較する。ラスタの論理転送量は解像度に比例して1フレーム2,073,600／8,294,400バイト。コンテキスト確保、WebGL版、WebGL線幅、メインとWorkerのレンダラー、フィードバック座標と独立閉形式を記録する。GPUのコマンド発行とACK時刻を同じGPU完了時刻として比較しない。合成の細線対照は作品のベジェ、線幅、半透明、重なり、選択精度を代表しない。

```powershell
# Windows実機候補。ブラウザーのレンダラーとnvidia-smiの両方で照合。
nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv
$env:FORMULA_GPU_EXPECT = 'RTX 5050'
$env:FORMULA_GPU_POWER = 'high-performance'
$env:FORMULA_CHROMIUM_CHANNEL = 'msedge'
node docs/formula-analysis-phase5/bench-gpu.mjs test-results/phase5-windows-gpu-new
```

`FORMULA_GPU_EXPECT` に一致するWebGLレンダラーが得られなければ、そのデバイスの結果を `SKIP` とする。ソフトウェア対照は同じオプションで混ぜず、新規フォルダーで `FORMULA_GPU_EXPECT` を外し、`FORMULA_CHROMIUM_ARGS` に `['--use-angle=swiftshader','--enable-unsafe-swiftshader']` 相当のJSONを指定して再実行できる。引数の採用と実際の描画デバイスは出力で照合する。`FORMULA_COUNTS`、`FORMULA_DPRS`、`FORMULA_METHODS`、`FORMULA_FRAMES` で部分試行に絞れる。

## Linux RTX 5060 の再測定

承認済みLinux機で、固定HEADの作業コピーとNode・Playwrightの依存を用意する。リポジトリーの固定依存を `npm ci` で復元し、必要なChromiumを `npx playwright install chromium` で準備する。表示サーバーを使用できるデスクトップセッションで起動する。インストール作業と計測を時間で分ける。

```bash
git rev-parse HEAD 'HEAD^{tree}'
mkdir -p test-results
FORMULA_FRAMES=120 bash docs/formula-analysis-phase5/bench-linux.sh test-results/rtx5060-linux-new
```

GPU名、ドライバー、ブラウザーの実レンダラー、単位ごとの生標本を照合する。`gpu-telemetry.csv` は1秒間隔のデバイス全体の測定で、単独フレームと一致させない。ブラウザーにRTX 5060が出ない条件、ヘッドレスでのソフトウェア条件、対象Linux機に接続できない条件は、それぞれの再現記録を保持する。
