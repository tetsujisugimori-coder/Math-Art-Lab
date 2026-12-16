# 第6次の性能試験を再実行する

旧版と候補版・固定版の操作HTMLを、実行前に各版のHEAD、tree、SHA-256と照合する。`bench-ordered.mjs` は版と順番をJSONで固定し、各試行を同じChromium実行条件の別プロセスで起動する。既存の `bench-integrated.mjs` が記録する描画と解析の発行間隔、主スレッドCPU、OS全体のCPU、メモリー、発行時刻の遅れを比較する。各短時間試行の条件を固定し、版の順番を交替する。3版の長時間試行は5,000式、60秒を中心にする。表示・解析が継続した試験結果と、描画・解析のp95、33.3 msの描画目標をそれぞれ記録する。

```json
{
  "editions": {
    "phase4": {"path":"path/to/phase4.html","head":"<HEAD>","tree":"<tree>","sha256":"<SHA-256>"},
    "phase6": {"path":"path/to/phase6.html","head":"<HEAD>","tree":"<tree>","sha256":"<SHA-256>"}
  },
  "runs": [
    {"edition":"phase4","counts":[100,500,1000,5000,10000],"durationMs":3800},
    {"edition":"phase6","counts":[100,500,1000,5000,10000],"durationMs":3800},
    {"edition":"phase6","counts":[5000],"durationMs":60000},
    {"edition":"phase4","counts":[5000],"durationMs":60000}
  ]
}
```

```powershell
node docs/formula-analysis-phase6/bench-ordered.mjs path/to/PLAN.json test-results/phase6-comparison-new
```

`bench-trace.mjs` は同じ操作を短時間で実行し、DevToolsのイベントとCPUプロファイルを保存する。`FORMULA_TRACE_INTERNAL=1` にすると、第6次の計測用コールバックから式評価、座標生成、変換、パス生成、SVG、Canvas、WebGL、解析、索引を収集する。SVG内の下位工程は時間が重なるため、親工程と足し合わせない。`chrome-trace.json` の集計は同一イベント分類・同一スレッド内の重なりを除く。他分類・他スレッドの並行実行時間は別々の列で読む。既存版でオプションを指定しない場合はDevToolsの観測のみ行う。計測負荷を伴うため、通常の60秒試験と同じ集計に含めない。

```powershell
$env:FORMULA_TRACE_INTERNAL='1'
$env:FORMULA_TRACE_COUNT='5000'
$env:FORMULA_TRACE_RENDERER='svg'
node docs/formula-analysis-phase6/bench-trace.mjs 'file:///C:/path/to/Formula-Analysis-Studio.html' test-results/phase6-stage-trace-new
```

Windowsのブラウザー描画は [第5次の描画比較手順](../formula-analysis-phase5/bench-reproduction.md) を再利用できる。GPU名はOSとブラウザー、Offscreen WebGLではWorkerの実コンテキストから確認する。GPU描画比較は合成数式の細線を使い、作品の編集・解析・逆引き・複数レイヤー合成を含む統合性能とは別条件。描画発行、フレーム間隔、GPU完了時刻は異なる計測点である。

## 承認済みのLinux RTX 5060環境

対象の既存Linux環境で固定HEAD/treeを復元し、既存のNodeとブラウザーを用意する。ブラウザーのインストールや設定調整は計測前に個別に扱う。調査先の設定に触れず、再現キットを既存の承認済み接続経路で実行する。実行時のOS、PCIデバイスとドライバー、ブラウザーの実レンダラーとWorkerのWebGLを原票に記録する。

```bash
mkdir -p test-results
FORMULA_DPRS=1,2 FORMULA_FRAMES=120 \
  bash docs/formula-analysis-phase6/bench-linux-rtx.sh <HEAD> <TREE> test-results/phase6-physical-linux-new
```

別のGPUやソフトウェア実装が実際に選ばれた場合はその条件として記録する。Windows RTX 5050 Laptop GPUとの比較では、OS、CPU、ドライバー、ブラウザー版、DPR、フレーム同期条件も比較対象に含める。物理Linux機に接続する既存経路が得られない場合はLinux実測を `NOT_TESTED` とする。
