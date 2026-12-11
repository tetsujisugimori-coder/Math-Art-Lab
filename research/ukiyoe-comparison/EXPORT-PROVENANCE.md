# 固定フレームの入力と来歴

## 固定版と試作

既定の `--mode draft` は編集中の試作向け。表示に使うファイルをメモリーへ一度読み、Gitの参照版と作業ツリーの状態を目録に残す。

`--mode fixed` は入力側で指定したコミットとtreeおよび両時点の作業状態を照合する。追跡変更と未追跡ファイルがある場合は拒否する。描画用HTMLと6モジュールを固定Gitオブジェクトから取り出して供給する。WindowsのCRLFを正規化した作業ツリーとの照合と、実バイトのSHA-256も別欄とした。

固定版の実行には、事前に確認した入力SHA-256とツール構成表を指定する。Node.js、Playwright実体と依存packageのSHA-256、lockfileのSHA-256、Chromium・FFmpeg・FFprobeの指定バイナリーを観測する。Chromiumの起動後にバージョンも記録する。OSライブラリー、フォント、GPUドライバー、ブラウザーの補助ファイルはこの構成表のハッシュ範囲に含まれない。この書出しはBlenderを呼び出さない。

```powershell
node research/ukiyoe-comparison/export.mjs --write-toolchain test-results/toolchain.json --ffmpeg <FFmpeg> --ffprobe <FFprobe>
node research/ukiyoe-comparison/export.mjs --mode fixed --head <HEAD> --tree <tree> --input-sha256 <SHA256> --toolchain test-results/toolchain.json --project <入力JSON> --output test-results/<新規出力> --ffmpeg <FFmpeg> --ffprobe <FFprobe>
```

## 観測範囲

独立したブラウザーコンテキストに、閉じたローカルHTTP経路で描画ファイルを供給する。Playwrightが読んだHTTP応答本文を照合し、未登録URL、サービスワーカー応答、応答バイトの不一致、欠測を拒否する。元設定JSONまたはプリセット文字列と、ブラウザーで検証した設定はそれぞれ出力する。画像は固定時刻・描画状態・SHA-256、動画はエンコード引数・寸法・PTS・デコード枚数・全バイトSHA-256を記録する。エンコーダーへ渡すファイルはその前後に再照合する。

HTTP応答とアプリが描いた画素は実測。エンジン内部の計算が原バイトからどの経路で因果的に影響を受けたか、エンコーダーが実際に開いたファイル記述子や実オペランドの外部観測は未試験。非可逆圧縮の動画はPNG原物と区別する。

## 負対照と再生成

`node research/ukiyoe-comparison/source-seal-check.mjs <新規出力> <FFmpeg> <FFprobe>` は、固定版の隔離checkoutを使う。旧幾何の差替え、lockfile・未追跡ファイル、入力JSON実バイト、実際にブラウザーへ返した異なる媒体、サービスワーカーの模擬観測、実行構成表差替え、同一ホストの別プロセスからの固定再生成を確認する。異なる環境・資格情報の独立再生成は別判定。

[Execution Trust Lab #2](https://github.com/tetsujisugimori-coder/execution-trust-lab/issues/2) の観測単位に合わせて、保存された入力、取得した応答、描画結果、再生成した結果を記録する。
