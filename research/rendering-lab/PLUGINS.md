# 描画プラグイン台帳

2026-12-08に公式説明・GitHub・公開配布物と照合。Webのライブラリは研究ディレクトリに `npm ci --ignore-scripts` で導入し、固定版・整合性・全推移依存は [package-lock.json](package-lock.json) を正本とする。Web描画にサービス認証・ファイルシステム権限は不要。設定JSONは利用者が選んだローカルファイルのみ読む。性能は [README](README.md) とブラウザー原票に記載。費用は以下のWeb・Blenderローカル機能にAPI従量課金なし。

| 名称／開発元 | 実験版・ライセンス | 依存・導入・環境 | 実装・長短・保守・暫定扱い |
| --- | --- | --- | --- |
| Canvas 2D／ブラウザー標準 | Chromium/WebKit実測版。追加ライブラリなし | Canvas 2D、ブラウザー内 | 色・線幅、10単独効果、L0–L4、PNG。少ない配布量で基準・軽い装飾候補。ラスタなので拡大時は480pxの解像度を超えない。 [仕様案内](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API) |
| SVG／ブラウザー標準 | 同上 | SVG DOM。共通効果の背景はCanvas下層 | 主輪郭をvector pathで描画。線を拡大表示する候補。基準の480px PNGに書き出すときはラスタへ変換。 [仕様](https://www.w3.org/TR/SVG2/) |
| p5.js／Processing Foundation・コミュニティ | 1.11.11、LGPL-2.1（配布版メタデータ） | JS。npmランタイム直接依存なし。ブラウザー内。1.x系を固定 | 連続頂点を使う即興制作候補。初回読込量が大きい。上流2.4.0の互換性は未試験。将来配布時はライセンス通知・ソースへの案内を別途評価。 [公式リポジトリ](https://github.com/processing/p5.js) |
| Paper.js／Jürg Lehni・Jonathan Puckey | 0.12.18、MIT（固定npm版） | ブラウザーのPaperScope、追加のNode用canvas/jsdomは未導入 | ベクター編集・線のグラデーション候補。初回試行で文字列の内部スタイル書込エラーを両ブラウザーで観測し、明示的なColorインスタンスへ修正。上流0.17.0系は未試験。 [公式リポジトリ](https://github.com/paperjs/paper.js) |
| Rough.js／Rough Stuff・Preet Shihn | 4.6.6、MIT | Canvasアダプタ。hachure-fill、path-data-parser、points-on-curve、points-on-path | 固定シードの手描き線。数学座標を表示する主輪郭用途は保留。線の筆致比較向け。調査時の上流最終pushは2024年7月。 [公式リポジトリ](https://github.com/rough-stuff/rough) |
| Three.js標準／Three.js authors | r180（0.180.0）、MIT。既存本体と同じ版 | WebGL 2。同一点列から三角形の帯を作成 | 光色と幅が必要なGPU描画の候補。起動失敗時はCanvasに戻る。 [公式ドキュメント](https://threejs.org/docs/) |
| Three.js addons／Three.js authors | r180、MIT | 公式のEffectComposer・RenderPass・OutputPass、UnrealBloomPass、AfterimagePass | Bloomと点の残像を比較。画質評価は公式パスと外部処理の別々のケースで実施。強度、透明合成、解放を要確認。 [Bloom](https://threejs.org/docs/pages/UnrealBloomPass.html)・[Afterimage](https://threejs.org/docs/pages/AfterimagePass.html) |
| postprocessing／pmndrs | 6.38.0、Zlib | WebGL 2。ピアThree >=0.157.0 <0.182.0と固定r180が整合 | 外部EffectComposerとBloomEffect。多数の後処理を組む候補。上流6.39.6も確認、互換性未試験。 [公式リポジトリ](https://github.com/pmndrs/postprocessing) |
| PixiJS／PixiJS contributors | 8.13.2、MIT | WebGL優先のGraphics。earcut、eventemitter3、tiny-lru、@pixi/colord ほか。全11直接実行依存の詳細はlockfile | 2D GPU描画の別実装候補。WebGPUバックエンド未試験。上流8.23.0も確認。 [公式リポジトリ](https://github.com/pixijs/pixijs) |
| PixiJS Filters／PixiJS community | 6.1.5、MIT | PixiJS 8、@types/gradient-parser。外部フィルター | AdvancedBloom、RGBSplit、Noiseを接続。RGBSplitとNoiseは該当効果を選んだ時だけ適用。標準Pixiとの描画差を評価する候補。 [公式リポジトリ](https://github.com/pixijs/filters) |
| GLSL／WebGL 2、実験コード | Three.js r180のShaderMaterial | 既存Three.js | 画素位置由来の粒と線上の光沢。輪郭形状は共通帯。点ごとの色の制御候補。 |
| Blender／Blender Foundation | 4.5.17 LTS、GPL-3.0-or-later | 公式Windows portable、内蔵Python、Cycles/Eevee、Geometry Nodes、Compositor。プロジェクトに追加アセットなし | 480pxの立体静止画。鏡面、拡散、透過、照明の検討候補。ブラウザーのランタイムからは分離。 [LTS](https://www.blender.org/releases/4-5/)・[ライセンス](https://www.blender.org/about/license/) |
| Brushstroke Tools／Blender Studio | 1.2.3、GPL-3.0-or-later | Blender 4.2以降。配布アセットとGeometry Nodes。ファイル読書き権限あり。オフライン用実験プロファイルに配布ZIP導入 | SURFACE_FILLを試験。UVが必要で筆致は管の表面への追加。セットアップ手順と判定はREADME。 [公式拡張](https://extensions.blender.org/add-ons/brushstroke-tools/) |
| Ucupaint／Yusuf Umar | 3.0.2、GPL-3.0-or-later | Blender 4.2以降。画像の読書き権限あり。公式拡張APIのhashで固定、同じ隔離プロファイルだけで有効化 | マテリアルのレイヤーを生成する用途。公式紹介ページのキャッシュと版が違うため、公式API・実ZIPのマニフェストを採用。 [公式拡張](https://extensions.blender.org/add-ons/ucupaint/)・[公式配布API](https://extensions.blender.org/api/v1/extensions/) |

## 外部描画・生成

| 候補 | 比較の用途 | 状態 |
| --- | --- | --- |
| fal／fal.ai | モデルごとの画像変換・参照映像。モデル単位で版、利用権、課金条件、入力転送先の確認が必要。 [公式カタログ](https://fal.ai/explore) | 調査。サービス実行NOT_TESTED。 |
| Runway／Runway | 画像から映像、短時間で材質や光の案を試せる。入力画像と生成条件を外部に送るサービス。 [開発者仕様](https://docs.dev.runwayml.com/assets/inputs/) | 調査。サービス実行NOT_TESTED。 |
| Adobe系／Adobe | トーンや影の画像編集、生成スタイル変換。製品・機能ごとに利用条件が異なる。 [公式機能一覧](https://www.adobe.com/express/feature/image/editor) | 調査。サービス実行NOT_TESTED。 |
| GPT Image／OpenAI | 参照画像編集と案出し。線形状の維持を別に検査する必要がある。 [公式仕様](https://developers.openai.com/api/docs/guides/image-generation) | 調査。サービス実行NOT_TESTED。 |

外部サービスへの作品データ送信と課金が別承認のため、画像・動画はすべて数式から直接描画したローカル成果物。外部試験を行う場合は、比較図形を480pxで固定し、元輪郭からの距離分布・半径偏差・閉曲線数を確認する。入力、出力、サービス名と版、同意した条件を現地に記録する。
