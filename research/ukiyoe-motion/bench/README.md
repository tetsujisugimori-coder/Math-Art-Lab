# Canvas 2D／SVG の隔離比較

浪裏の同じ標本点列を二つの描画アダプターに渡す。各座標を .01 単位に揃え、座標列と幅の一致を反復ごとに検査する。版画効果とプレイヤーの制御は外す。初回は事前に数式で形状を生成したページで各方式を初めて描く操作。静止条件は同じ一枚を繰り返し描く。アニメ条件は同じ時刻列を使う。測定日は原票に記録する。

- Windows ローカルのギャラリア、Node と Playwright。Chromium と Windows WebKit、1365×900 と 390×844、簡略・中精細・高精細。DPR はどちらの表示幅でも1。エンジン内で対応する内容を比較し、固定の幅以外をiPhone実機と解釈しない。
- 条件ごとにウォームアップ5回、既定42標本、2反復。CanvasとSVGを連続して測り、条件・反復に応じて順序を交替する。測定中に画像キャプチャは行わない。
- 初回の描画命令完了と次のrAF、rAF間隔、命令時間、DOM要素数、ホスト全体のCPU時間を記録する。PlaywrightでネイティブのボタンをEnter操作し、イベント処理から次のrAFまでの時間を記録する。
- 長時間再生は固定の時刻列を再利用し、原票配列を増やさずにメモリ推移を測定する。既定45秒×4条件。ChromiumはCDPのJSヒープを比較。WebKitのJSヒープ、両者のGPUメモリは `NOT_MEASURED`。
- 命令の戻り時刻と実画面の更新時刻は別で、ディスプレーの更新は未測定。rAF FPSはコールバックの頻度。アイドルrAF中央値の1.5倍を超えた間隔の件数を数える。実際に落ちた表示フレーム数は未測定。
- ホスト全体CPUは同じ時間の他プロセスも含む。映画レンダリングや検証などのチーム内高負荷処理を止めてから実行する。通常のOSや常駐アプリは動き続ける。

リポジトリ内で `node research/ukiyoe-motion/bench/run.mjs test-results/draw-repeat` と `node research/ukiyoe-motion/bench/report.mjs test-results/draw-repeat` を順に実行する。Playwrightと2つのブラウザーが必要。`--frames=42`、`--repetitions=2`、`--soak-seconds=45` で変更できる。測定値を比較する際には実際の条件を原票で照合する。

## 観測結果

2026-12-10 12:09:45〜12:16:09 JST に、ギャラリアの Windows 10.0.26300 x64、Node.js v24.20.0、Playwright 1.58.2 で96条件反復を完了した。全48対で標本列のSHA-256が一致した。映像の書き出しと別UIの回帰試験は停止していた。開始時のホストCPU使用率は7.4%。

高精細の動画を携帯幅で再生したとき、ChromiumのrAFはCanvas 60.0 fps、SVG 43.9 fps。Windows WebKitではCanvas 35.0 fps、SVG 12.8 fps。PC幅のChromiumでは命令時間のp95がCanvas 3.3 ms、SVG 18.55 msと開いた一方で、rAFはCanvas 29.3 fps、SVG 40.3 fps。45秒の連続描画も同方向だった。画面更新の実測を加えるまでは、命令時間だけで鑑賞時の滑らかさは判断できない。

高精細の DOM 要素数はCanvas 1、SVG 321。現在のSVGアダプターは描画ごとに要素を組み立て直す。HTML要素を再使用するSVG実装や、差分更新した場合の性能は未測定。ChromiumのJSヒープは3時点を取得した。自然なGCの時刻を制御していないので、45秒間の増減から長期メモリリークの有無は判定できない。

[集計](evidence/render-comparison.md)・[CSV](evidence/render-comparison.csv)・[全標本原票](evidence/render-comparison.json)
