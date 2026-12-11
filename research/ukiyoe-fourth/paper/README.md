# 数式ペーパーアート工房「紙のかたち」

第4次の制作担当は、ギャラリアのCodex Localで浪裏・赤富士・跳ねる蛙を紙の立体に展開した。第3次 #77 の固定HEAD `1af9119e99b922e88c2446a33aec7a39721b4628`、tree `f71d115bc0cc9e1e3f20dd95f47dec4ac6c5b010` から数式を読み込んだ。実ファイルのSHA-256とLF正規化したGit blobを別々に計算した。浪裏は第2次の原票と設定・全層・全図形が一致し、今回評価した15層159図形は旧成果を保持した。

| 作品 | 元層・図形・点 | 折りのGLBメッシュ | 数式の評価時刻 |
|---|---:|---:|---:|
| 神奈川沖浪裏 | 15・159・7,954 | 257 | 0.00 |
| 赤富士 | 11・78・6,156 | 78 | 0.00 |
| 跳ねる蛙 | 8・98・3,340 | 104 | 0.43 |

## 比較できるもの

- 左のCanvas 2DとSVGは同じ760×470の点列を同じ順番で描く。右は切り絵、積層、浮き彫り、折り、正面、光源対照を切り替える。輪郭の大きさ、画面の倍率と背景を揃える比較には、同じ斜めカメラの切り絵・積層・浮き彫り・折りを使う。
- 切り絵は薄い切抜きと弱い影、積層は層の奥行きと縁、浮き彫りは主要部品の高さを変える。折りは元平面で `u = 406` を境に高さを変える。座標変換は `x = (u − 380) × 0.01`、`y = (235 − v) × 0.01`。画面の点座標を保ち、折りの右側だけに `max(0, u − 406) × 0.0032` を加える。紙の長さ保存を課した物理シミュレーションは対象外。
- 光源対照は同じ折りのモデル、同じカメラ、同じCycles設定で主光の横位置だけを反転した。左光では浪裏の泡と舟の縁に影が落ち、右光では波頭の凹凸が別の順序で見える。赤富士では斜面の色境界の見え方が変わり、蛙では前脚と影が読み取りやすくなる。これらは制作担当AIの鑑賞所見。
- `wave-v3-v4.png` は左に第3次のレリーフ、右に第4次の折りを並べた。元の座標は一致する。レンズ、視点、照明、層の設定が変わるため、単一の加工の効果を調べる場合は第4次内の対照を使う。初回試作では斜め視点で紙面が見切れたため `production/` に保持し、固定アップ方向で再制作した版を `release/` に収録した。

## 鑑賞・編集・交換

`viewer-final/index.html` はローカルHTTPで開く。統合時は、同ディレクトリの `index.html`、`viewer.css`、`viewer.js`、`LICENSE-Three.js.txt` と、隣の `release/` を同じ配信ディレクトリに置く。作品と描画方式を選んで画像を比べ、「操作できる立体を表示」でGLBを読み込む。角度と光は矢印キーでも調整できる。モバイル幅では縦に並ぶ。Three.jsはr180でMITライセンスを同梱。原典画像、外部フォント、外部生成サービスを作品の描画に使用していない。

各作品の `paper.blend` は編集用正本。Outlinerでcut／stack／relief／foldのうち一つを表示し、形状・縁材質・墨の曲線・光源・カメラを個別に編集できる。数式の制御データと点列はText Editorの `Formula point samples.json` または隣の `geometry.json` から確認できる。`paper.glb` は折りの形状、色・粗さ、部品IDを含む独立した鑑賞・交換データ。Blender固有の手続きの紙目ノードはBlendに収録している。 [Blender glTFマニュアル](https://docs.blender.org/manual/en/4.5/addons/scene_gltf2.html)

## 実行と検査

- 2026-12-11 21:47〜21:52 JSTにNode.js 24.20.0、Blender 4.5.17 LTSで数式評価・静止画出力。608×376、Cycles CPU・4スレッド・8 samples。各作品6枚の形式、寸法、SHA-256、光源座標の差を `release-verified.json` に記録した。
- Blenderで3本のBlendを再度開き、4処理の部品識別、材料、2灯、カメラ、埋込み座標を確認。3本のGLBを別シーンへ再読込みして元の159／78／98の部品ID対応を照合した。GLBのメッシュ形式への変換後もIDを引けることを確かめた。実行担当自身による再読込み。 [roundtrip.json](roundtrip.json)
- 浪裏の短編は384×238、3.000秒、12fps、36枚。数式の時刻を固定し、同じ紙の周囲をカメラで移動した。Cycles CPU・4スレッド・3 samplesで133.16秒。FFmpeg／FFprobe 9.1でH.264・VP8を生成し、両形式の全36 PTSを原連番の時刻と照合した。非可逆YUV 4:2:0で生成した。 [映像の来歴](movies/manifest.json)
- 同じ浪裏シーンの256×160・4 samplesでCPUとCUDAを実描画した。CPU 0.4319秒、RTX 5050 Laptop GPUの初回CUDA 7.5931秒。画素比較はFFmpeg PSNR 68.77 dB。CUDAの準備を含む小規模な単発測定で、一般的な性能の順位は判断しない。 [GPU試験](gpu-control/measurements.json)
- Chromium 145.0.7632.6（SwiftShader・1200px）とWindows Playwright WebKit 26.0（390px）で三作品のCanvas／SVG、加工画像、GLBの実ロード、キーボードによる回転での画素変化、横スクロールの有無を確認した。iPhone実機・VoiceOverはNOT_TESTED。 [ブラウザー試験](browser-check.json)

## 再制作コマンドの引数

| スクリプト | 引数 |
|---|---|
| `node export-paper.mjs` | 固定ソースcheckout、新規出力ディレクトリ、第3次の比較用wave-geometry.json |
| `blender -b --factory-startup --python-exit-code 14 --python build-paper.py -- stills` | geometry.json生成済みディレクトリ |
| `blender -b --factory-startup --python-exit-code 14 --python build-paper.py -- lights` | Blend生成済みディレクトリ |
| `blender -b <paper.blend> --python-exit-code 14 --python build-paper.py -- animate` | 新規連番ディレクトリ |
| `python encode-paper.py` | FFmpegディレクトリ、入力Blend、連番ディレクトリ、新規映像ディレクトリ |
| `node bundle-viewer.mjs` | node_modulesのある作業ルート、固定ソースcheckout、新規Web出力 |
| `node check-viewer.mjs` | node_modulesのある作業ルート、Web出力ディレクトリ、新規試験結果JSON |
| `node verify-paper.mjs` | 最終モデルディレクトリ、新規検査結果JSON |
| `blender -b --factory-startup --python-exit-code 14 --python verify-roundtrip.py --` | 最終モデルディレクトリ、新規検査結果JSON |
