# 神奈川沖浪裏　数式からつくる紙のレリーフ

第2次の数式画 UKI-05 を、精細度2・時刻0・飛沫係数1で評価した15層・159図形を使用。主要な形は三次ベジェ、帯状の波は正弦関数、飛沫は放物線上に配置した楕円です。原典画像を立体化していません。Blenderでは図形の `x,y` を固定し、描画順に奥行きと小さな厚さを与えました。制作・観測はWindowsのギャラリアでCodex別担当が実施しました。

| 比較 | ファイル | 変えた条件 |
| --- | --- | --- |
| 平面の基準 | `web-observations/wave-canvas.png` | 元のCanvas 2D描画。配色と余白を確認できる。 |
| Three.js 2.5D | `web-observations/wave-three-2.5d.png` | 薄い層を平行投影する。 |
| Three.js 3D試作 | `web-observations/wave-three-3d.png` | 透視投影の斜め視点と輪郭の押し出し。層の離れ方が見える。 |
| Blender正面 | `relief-v3/wave-front.png` | 正面の平行投影。紙の重なりと左からの影を加える。 |
| Blender斜め | `relief-v3/wave-oblique.png` | 同じ形状・同じ照明で斜めから見る。 |
| Blender照明対照 | `relief-v3/wave-oblique-light-right.png` | 固定の斜め視点で主光源だけを右へ移す。 |
| Blender円弧移動 | `video-v3/wave-relief-h264.mp4`、`video-v3/wave-relief-vp8.webm` | カメラだけを3秒間移動。作画の時刻と図形は固定。 |

浅い影で波頭の輪郭と舟の重なりが見えやすくなります。斜めでは紙の端と余白の変化が分かる一方、版画の画面いっぱいに迫る構図は弱まります。流体シミュレーションも、裏面を含む波の独立造形も行っていません。所見は制作担当AIの鑑賞で、人間による評価は実施していません。

## 鑑賞と編集

- `relief-web-v2/index.html` を開くと、CanvasとThree.jsをオフラインで比較できます。キーボードで視点を変更し、平行投影と透視投影を切り替えられます。WebGL 2が使えない場合はCanvasを表示します。
- `relief-v3/wave-relief.blend` はBlenderで編集できます。元の数式サンプルをテキストデータに収録し、層、光源、カメラのキーフレームを個別に保持しています。
- `wave-geometry.json` に式、係数、図形、座標、色、ソースHEAD/treeを記録しています。元コードの2ファイルは固定Git blobを照合して使用しました。

## ローカル再制作

```text
node export-wave.mjs <第2次の固定ソース> <新規geometry.json>
blender -b --factory-startup --python-exit-code 14 --python build-relief.py -- stills <新規出力先> --geometry <geometry.json>
blender -b <wave-relief.blend> --python-exit-code 14 --python build-relief.py -- animation <新規連番出力先>
python encode-relief.py <FFmpeg/FFprobeのあるフォルダー> <連番出力先> <新規映像出力先>
node package-web.mjs <第2次の固定ソースとnode_modules> <新規Web出力先>
node check-web.mjs <第2次の固定ソースとnode_modules> <Web出力先> <新規検査出力先>
```

静止画は608×376・Cycles CPU・4スレッド・12 samples。連番は456×282・12 fps・4 samples・36枚。1始まりのPNG連番に対し時刻は `(番号 - 1) / 12` 秒です。36枚の生成には201.78秒、H.264のエンコードに0.46秒、VP8には10.73秒かかりました。FFprobeで36フレームの順序、PTS、3.000秒、解像度を確認し、復号した冒頭・中間・末尾の画素を対応する元PNGと照合しました。`video-v3/video-manifest.json` に全フレームのSHA-256と比較結果があります。

Blender 4.5.17 LTS、FFmpeg／FFprobe 9.1、Node 24.20.0、Chromium 145.0.7632.6、Playwright 1.58.2、Three.js r180。Blenderの機器列挙でIntel Core i7-14650HX、NVIDIA GeForce RTX 5050 Laptop GPUのCUDA／OptiXを確認。BlenderのGPU描画は未試験。Web比較はChromiumのSwiftShaderで、オフラインのローカルファイルと携帯幅390pxを検査しました。iPhone実機とVoiceOverは未試験です。

初回v1は多角形三角分割の戻り値の扱いで停止。v2はカメラのロールにより余白が大きく切れ、v3で固定アップ方向と焦点距離を修正しました。初回ログとv2比較画像は作業領域に保持しています。
