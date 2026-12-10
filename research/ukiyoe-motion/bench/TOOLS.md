# 画材・制作ツールの比較

固定済みの [PR #70 の実演と計測](https://github.com/tetsujisugimori-coder/Math-Art-Lab/tree/c7b67ecac492a3590cc50c8476226bfbf3e6eadf/research/rendering-lab) と [PR #73 のGPU・長時間・映像試験](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/f6ea7819cf71ab17ec916a5ad708deb0f084dfb9/research/rendering-studio/STATUS.md) を再利用した。第2次の追加描画実験は工房の試作ルートに置いた。元の数式データは各ツールで再利用する。

| ツール | 役割・制作適性 | モバイル・オフライン | 導入、配布と判断 |
| --- | --- | --- | --- |
| Canvas 2D | 数式の頂点から即時描画。多くの線分・色面・版画効果の合成に適する。数式編集や選択UIはアプリ側で担当する。 | 標準機能。同一の数式素材で両エンジンを確認。オフライン可。 | 外部ライブラリの追加なし。画像書出しに採用。 |
| SVG | 形状がDOMで選択しやすく、輪郭や軌道を拡大表示できる。毎フレーム全パス差し替えの負荷は今回の計測で検討。 | 標準機能。両エンジンで同じサンプル。オフライン可。 | DOM上の比較・編集表示に採用。追加配布0。 |
| p5.js | 手続き的スケッチ、操作付きの描画試作。数式モデル・制御点編集は別に持つ。 | JavaScriptをローカルに配布すれば通信不要。今回の実機なし。 | #70で1.11.11を比較。固定版LGPL-2.1、配布・ソース案内が必要。工房へ未追加。今回は追加配布0。 |
| PixiJS | GPUでスプライトや大量形状を管理。既存の輪郭をGraphicsに渡して効果を追加できる。 | 描画バックエンド・GPUに依存。#70でWebGL優先を試験、WebGPU未試験。 | #70は8.13.2（MIT）とFilters 6.1.5（MIT）。シェーダーと解放経路が保守負荷。工房へ未追加。 |
| JSXGraph | 座標平面上の交点、グラフ、幾何編集と教材。原画の独自レイヤーをそのまま移す機能は別途検討。 | ブラウザー内。公開仕様はマルチタッチ・Canvas/SVGを含む。 | [公式](https://jsxgraph.org/home/)・[ライセンス](https://github.com/jsxgraph/jsxgraph)。今回のインストール・容量測定・動作試験は未実施。 |
| math.js | 数式の計算と構文木。描画・アニメーション・座標編集のUIは別途必要。 | 計算機能はブラウザーで実行可能。 | [Apache-2.0](https://github.com/josdejong/mathjs/blob/develop/LICENSE)。任意式の安全制御と依存追加が必要。今回の工房は明示した型を使い未追加。 |
| WebGL | 奥行き、反射、色の演算。高密度の粒・立体の候補。投影、リソース再生成・解放と代替表示が必要。 | Safari・Windows等のGPU差を個別に検証。ローカル利用可能。 | 標準API。試作は既存Three.js経由。#73で点群効果と復帰を実測。 |
| Three.js | 紙の重なり、カメラ、照明、および2.5D合成。平面の数式や制御点は別管理。 | WebGL2・GPU依存。資産を同梱してオンラインサービス不要。 | 既存のr180（MIT）を再利用できる。新規依存0。Bundleは使用範囲依存のため単独で未計測。 |
| Blender | 編集可能な立体、ライティング、カメラ、固定時刻の映像。形状はサンプル曲線・メッシュへ変換。 | 制作はPC向け。視聴時は作成した動画へ変換し、iPhone上のBlenderは対象外。 | #73は4.5.17 LTS（GPL-3.0-or-later）。ブラウザー配布版には同梱しない。方式・画質でレンダー費用が変わる。 |
| FFmpeg | 数式画そのものの編集機能はなく、連番の符号化・変換・結合・音と映像の同期に適する。 | PCのオフライン書出し。動画側のコーデックで視聴範囲が決まる。 | ビルドに応じて[LGPL／GPL条件](https://www.ffmpeg.org/legal.html)による。実行環境で利用し、バイナリーは工房に同梱しない。 |

描画性能は平面のCanvas/SVGを同条件で測る。JSXGraph・math.jsは編集と計算、Three.js・Blenderは立体と構成、FFmpegは映像符号化で評価する。別の用途の数値は相互の速度順位に使わない。既存研究のバージョンとライセンスは [固定済みのプラグイン台帳・lockfile](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/c7b67ecac492a3590cc50c8476226bfbf3e6eadf/research/rendering-lab/PLUGINS.md) に記録されている。実行物の作者・権利表示は個別作品の原典記録を参照。
