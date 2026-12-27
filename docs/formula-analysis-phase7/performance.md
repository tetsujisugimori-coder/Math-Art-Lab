# 工程CT・CV　5,000式の停止区間と物理GPUの識別

2026-12-17 JST、ギャラリアのWindowsローカルWORK。計測 `/root/audit`、統括 `/root`、他の実ブラウザー計測は排他枠を調整。Node.js 24.20.0、通常比較は Playwright Chromium 145.0.7632.6。Windowsビルドは `10.0.26300.10251`。固定第6次のHEAD `04da777018a74f948586673c501e0d373f07509b`、tree `449504cb21f97ec172d5838e7a18ab5959033a94`、HTML SHA-256 `876adc777af36a500d22db939d59701fca148bbc5e3c64e81bfc1874cfab95b7`。第6次配布HTMLと同一のバイトを使用した。 [固定版のDraft](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/90)・[所有者レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/90#pullrequestreview-6383677439)

## CT　同一版の60秒反復

5,000式の合成対照、固定版のSVG、focus解析、先頭の式を選択、1440×950・DPR 1、別プロセスの新規ブラウザーコンテキスト。rAFは画面の観測コールバック、描画と解析はそれぞれアプリが発行した時刻・シリアル。実画面の全フレームの表示やGPU処理完了の証明は含まない。

| 試行 | 描画発行p95／最大 | 解析発行p95／最大 | rAF 250 ms以上 | 再生継続・描画33.3 ms目標 |
| --- | ---: | ---: | ---: | --- |
| 第6次提出60秒の1走目 | 33.4／150.0 ms | 116.7／150.0 ms | 0 | PASS・FAIL |
| 第6次提出60秒の2走目 | 133.3／2,700.0 ms | 133.4／2,700.0 ms | 2 | PASS・FAIL |
| 再走1・12:43 JST | 133.4／183.3 ms | 133.4／183.3 ms | 0 | PASS・FAIL |
| 再走2・12:44 JST | 133.4／166.7 ms | 133.4／200.0 ms | 0 | PASS・FAIL |

旧停止の2区間は41.131602–43.414802秒（2,283.2 ms）、57.330902–60.030902秒（2,700.0 ms）。いずれもrAF・描画発行・解析発行のログが同じ区間に途切れ、次回の採取で全て進んだ。旧走のOS全体CPU割合は45.8%、新2走は25.0%／25.3%。旧走は同じ時間窓のネイティブトレースとホスト負荷の時系列を持たないため、負荷差や特定イベントとの先後関係は判定できない。最初の停止原票を保持する。

## CT　時刻を合わせた同一版トレース

別試行の60秒SVGで、ChromiumのトレースとrAF、描画時刻、解析シリアル・状態を取得。ホストCPUと空きメモリーを500 ms間隔で記録した。250 ms以上の間隔に目印を付ける仕組みを入れた。今回の508間隔はp95 133.4 ms、最大166.6 ms、250 ms以上0。Trace data lossはfalse。通常計測2走と合わせ、旧2件の秒単位停止は今回の3走では再現しなかった。

同じトレースの描画メインスレッドでは、約60.166秒の窓のうちタスク59.898秒、Script 26.309秒、Paint 17.269秒、Style 6.635秒、Layout 5.948秒、GC 0.820秒を観測した。分類内の重複を除いた時間で、分類間に重なりがある。最大rAF間隔の付近では前後のタスク、Script約92 ms、Paint約41 ms、GC約31 msを同じ窓に観測した。アプリ発行、ブラウザー描画、OSスケジューリング、GCのどれが旧停止を発生させたかは **UNKNOWN**。旧短時間の工程対照とはトレースの付加負荷が異なる。

通常60秒の測定範囲はCDPのScript・Style・Layout・TaskDuration、ホスト全体CPU、前後の空きメモリー、JS heapと描画・解析発行。トレース付き試行はPaint・GC・compositorを追加し、ホストCPUと空きメモリーを時系列で採取した。旧短時間のアプリ内計測だけが式評価・座標・変換・パス・描画・解析・索引を個別に観測している。通常・トレース付きの60秒ではアプリ固有の工程、Worker転送・計算・待機、CPU温度、GPUの温度・負荷・フレーム完了の時系列は未計測。合成でWorkerを既定使用していないため、実作品のWorkerへの移行をこの系列で評価しない。

本人向け原票は `test-results/formula-phase7-perf` の `phase6-prior-gap-analysis.json`、`phase6-original-60s/`、`phase6-new-gap-analysis.json`、`phase6-svg-trace-60s/`。82,143,998 BのCDPトレース、時刻ブリッジ、前後区間、固定版識別と試行ログを別々に保持した。

## CT　候補の描画経路対照

第7次候補HTML `candidate1.html` は510,828 B、SHA-256 `c1af96316faf1953ad8481e27f9ac1345b8759d17bb559a10af34177254b640d`。候補は固定HEADを埋める前の版。5,000式・各5秒を同じChromium、DPR・viewport、focus条件、別コンテキストで直列に測った。条件はSVGで第6次→候補、Canvasで候補→第6次、WebGLで第6次→候補。候補の実作品用Workerオプションは既定で無効、合成の既定描画・解析で比較した。

| 経路 | 固定第6次の描画／解析p95 | 第7次候補の描画／解析p95 |
| --- | ---: | ---: |
| SVG | 133.4／133.4 ms | 149.9／149.9 ms |
| Canvas・SVG混合 | 350.0／350.0 ms | 366.5／366.5 ms |
| WebGL混合 | 416.7／416.7 ms | 416.6／416.6 ms |

各経路の再生継続は6/6 **PASS**、描画33.3 ms性能目標は6/6 **FAIL**。各版・経路1走ずつの比較。Chromiumのソフトウェア描画条件であり、物理Edgeでの合成GPU対照とは環境が異なる。原票 `phase7-candidate1-short-matrix/`。

後続候補 `candidate2.html` は515,384 B、SHA-256 `f66570776eb4fd56fa57f8227988dc4fe480ac5e261dc5ed169324107d3b692e`。同じ5,000式SVG・focusで60秒を2走し、描画p95は133.3／116.7 ms、最大183.3／183.4 ms。解析p95 150.0／133.3 ms、最大183.4／183.4 ms。再生継続2/2 **PASS**、33.3 ms目標 **FAIL**、250 ms以上0件。1走目は最後の10秒にrAF約596回、解析発行97回。2走目は20～30秒のrAF約82回から40～50秒の約597回へ変わり、解析発行は80回から97回。走行内の状態差を単一p95から事後に原因付けできない。原票 `phase7-candidate2-60s/` と `candidate2-60s-gap-analysis.json`。

## CV　Windows GPU、Omarchy GPU、合成対照

WindowsのOS側 `nvidia-smi` はNVIDIA GeForce RTX 5050 Laptop GPU、ドライバー621.14、PCI `10de:2d98`、VRAM 8,151 MiB。Edge 159.0.4402.55のWebGLはANGLE NVIDIA / D3D11と一致。DPR 1・100式・8フレームの合成確認ではメインとWorker Offscreen WebGLの2経路も同GPUで識別し、3経路ともPASS。通常のPlaywright ChromiumのSVGトレースはSwiftShader。主たる統合p95を物理GPUで測った結果の欄には入れない。既存の100／5,000式、DPR 1／2、物理Edge描画対照は第6次原票にも保持する。12:56:40 JSTの別時刻スナップショットは46.31 °C、GPU稼働0%、3.46 W。60秒試行中の温度観測は **NOT_TESTED**。

Linux Power Labの後続公開記録では、所有者が内蔵SSDにOmarchyを導入し、通常起動、Wi-Fi、ブラウザー利用、RTX 5060とHyprland等のGPUデスクトッププロセスを観測。GPU識別はPCI `10de:2d05`、報告ドライバー620.85.02。Math-Art-Lab固定版のブラウザー／Workerを物理GPUに割り当てた比較と作品操作は **NOT_TESTED**。調査時点の公開票と案件承認から、今回のローカルCodexが使える承認済みの実機接続・操作経路は確認できなかった。遠隔設定・パッケージ変更を伴わない再現キットは別の担当が検証する。 [最新のSSD起動原票](https://github.com/tetsujisugimori-coder/linux-power-lab/blob/3cba7fd3dd0792c63aba886eb6d2e663565292a0/docs/handbooks/2026-12-16-omarchy-installation/LPL-INSTALL-20261216-03-Public-Record.md)・[Linux Power Lab #6](https://github.com/tetsujisugimori-coder/linux-power-lab/issues/6)

実機の比較は既存のNode.js、Playwrightおよび実ブラウザー環境が使えることを確認し、固定第7次の復元先で実施する。`bench-linux-rtx.sh` に固定HEAD/treeと新しい原票ディレクトリーを渡し、まずWindowsの100式・DPR 1・8フレームに合わせる。比較票にはOS、ドライバー、GPU PCI ID、ブラウザー版、main・Worker実レンダラー、選択した描画経路と発行間隔を残す。組合せの不足や異なる実効GPUは試験票で個別判定する。

```bash
FORMULA_COUNTS=100 FORMULA_DPRS=1 FORMULA_FRAMES=8 \
  FORMULA_METHODS=vertex-direct,worker-offscreen-webgl,worker-offscreen-vertex \
  bash docs/formula-analysis-phase6/bench-linux-rtx.sh <HEAD> <TREE> <new-evidence-directory>
```
