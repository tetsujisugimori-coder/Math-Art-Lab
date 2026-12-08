# Math Art Rendering Lab — 第1次実験

単位円に同じ座標を渡し、薄い色の輪郭、発光、粒子、立体の反射を比較した。**研究提出の判定は PARTIAL**。各方式の導入・表示、局所技術試験と研究結果の提出が対象。既存作品への採用・公開・統合は所有者判断とする。[研究Issue #69](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/69)

## 比較ポータル

リポジトリの研究ブランチで、以下を実行する。Node.js 24とnpmを使用する。Windows PowerShellの実行ポリシーでnpm.ps1が拒否される場合はnpm.cmdを使用する。

```sh
cd research/rendering-lab
npm ci --ignore-scripts
npm run dev
```

Viteが示すローカルURLを開く。左は常にCanvas 2DのL0。右で素材・方式・段階を選ぶ。「効果を一つずつ試す」でL0から単独効果を比較できる。「再生」は粒子や光の時刻を動かす。「画像保存」は右の480px PNG。「設定JSON」は素材・レンダラー・L段階・強度・効果を記録する。読み込み時は全フィールドを検証する。Blender画像はページ下部に静止画として掲載。

- [L0–L4の比較](evidence/sheets/levels.png) · [12方式の比較](evidence/sheets/renderers.png) · [方式名なし比較](evidence/sheets/renderers-blind.png) · [比較キー](evidence/sheets/renderers-key.json)
- [Canvas・WebGL・Blenderの比較](evidence/sheets/media.png) · [023の隔離適用](evidence/sheets/023-transfer.png) · [PC画面](evidence/browser/desktop.png) · [狭幅のWebKit画面](evidence/browser/webkit-375.png)
- [プラグイン台帳](PLUGINS.md) · [ハッシュ目録](evidence/manifest.json)

## 固定した条件

| 項目 | 条件 |
| --- | --- |
| 基準 | x=cos t, y=sin t。0≤t≤2π。720等分、終端を含め721点。正のyを画面上側へ投影 |
| 別素材 | 直線 x=2t−1、y=0.45x、0≤t≤1。バラ r=cos(3t)。リサージュ x=cos(3t)、y=sin(2t)。後二者は0≤t≤2π |
| 画像と座標 | 480×480、1座標単位144px、原点(240,240)。PC/狭幅のCSS表示は同じ画素を拡縮。用紙なども比較条件 |
| 乱数・時刻 | シード71031。Canvasの静止画は1.625秒。方式比較の最後は60分の1秒刻み45回を描画し、Afterimageの履歴を揃えた |
| 転用023 | 公開版と同じ純粋関数で、中心1.25、半径0.65の円の反転像を生成。像の中心・半径で正規化し、同じ点列にL0/L3を適用。公開版の教材や画面を含む全面置換ではない |
| Blender | 同じ点列から循環720点のPoly Curve、Curve Circle（半径0.033、24分割）でCurve to Mesh。正面正投影、縦横480px、尺度480/144、AgX。Cycles CPU 16 samples、Eevee 32 samples。各ケースの差分は生成スクリプトに明示 |

座標計算は [geometry.mjs](geometry.mjs)、装飾は [render2d.mjs](render2d.mjs) と [rendergpu.mjs](rendergpu.mjs) に置いた。形状を変更するのは、明示的な「変位」と、Rough.jsで描く見かけ上の筆跡。Rough.jsにも元座標を渡す。その他の装飾も像の太さ、色、光の広がり、粒子で知覚を変える。Blenderは中心線を保ち、太さ・光・材質を立体化する。Geometry Nodesの曲線中心線とブラウザー上の色付き画素を同じ測定対象として扱わない。

基準線の中心からの距離は1。テストでは単位円と正規化した反転像で全点の半径誤差が2×10⁻¹⁵未満、全素材で有限、座標の再現と終点を照合。10単独効果の画像がL0から変わることを比較し、データ側の形状変更が「変位」に限定されることも確認した。曲線の連続真値と720本の線分の最大矢高は単位円上で約1.0×10⁻⁵座標単位、480px時に約0.0014px。

## 描画条件と主観評価

L0は単色、L1は線幅と色、L2は色の段階と弱い光、L3は粒子・残像・減光・光芒を追加。L4は別色の線と画像ノイズを強く重ねる。Canvasでは輪郭、影とぼかし、screen合成、残像マーカー、粒子、紙目、色収差、光芒、周辺減光をそれぞれ観察できる。Canvas/Pixiの「紙目」は簡易粒状表現で、実材の物理モデルはBlender側の材質で扱う。

以下は作業担当の主観評価（1〜5）。数値は性能や所有者の判定と独立。L0–L2は時刻による見た目の変化が少ない。Blenderは静止画なので動きは対象外。方式名なし版を用意したが、第三者の盲検評価は未実施。

| ケース | 美しさ | 高級感 | 独創性 | 数式の視認性 | 動き | 装飾の適切さ | 完成度 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| L0 | 3 | 2 | 1 | 5 | 1 | 5 | 3 |
| L1 | 3 | 3 | 2 | 5 | 1 | 5 | 3 |
| L2 | 4 | 4 | 3 | 5 | 1 | 5 | 4 |
| L3 | 5 | 4 | 4 | 4 | 4 | 4 | 5 |
| L4 | 2 | 2 | 4 | 2 | 3 | 1 | 2 |
| Blender金（Cycles） | 4 | 5 | 3 | 5 | — | 5 | 4 |
| Blender Fog Glow | 4 | 3 | 3 | 4 | — | 4 | 4 |

L3の暖色の光は注意を輪郭に戻す。L4は複数の帯が別々の円に見えやすく、点が背景全域に広がるため中心線を追いづらい。023の説明用主線ならL1/L2、鑑賞用の切替としてL3を候補にできる。

## Blender再生成

公式Windowsポータブル4.5.17 LTS（build `2f5ec98689b8`）。配布ZIPは公式SHA-256 `282b9bfc14065d6341c0d70d83992f80bde09d99e0099bff260c94bbec93803d` に一致した。

```sh
node geometry-export.mjs coordinates.json
blender -b --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python blender_lab.py -- --coordinates coordinates.json --output generated --cases cycles-gold cycles-silver cycles-copper cycles-glass cycles-paper cycles-emission cycles-fog cycles-streaks eevee-gold
```

- [金の編集可能プロジェクト](evidence/blender/cycles-gold.blend) · [Fog Glow](evidence/blender/cycles-fog.blend) · [Streaks](evidence/blender/cycles-streaks.blend)
- [各静止画](evidence/blender/) · [レンダリング時間の原票](evidence/blender/timings.jsonl)
- アドオン検証では、新規の `BLENDER_USER_RESOURCES` を指定したオフライン用プロファイルで、公式配布ZIPをハッシュ照合して `blender --offline-mode --command extension install-file -r user_default -e ZIP` を実行した。標準レンダリングの再現にアドオンは不要。アドオンケースは同じ4.5.17を使用し、実験用プロファイルの環境変数を保持して再開する。 [CLI仕様](https://docs.blender.org/manual/en/4.5/advanced/command_line/extension_arguments.html)

## 測定の再現

```sh
npm test
npm run build
node capture.mjs evidence/browser local-recheck both
node contact-sheets.mjs evidence
node preserve.mjs --verify
```

上記でキャプチャし直す場合は出力先を新規ディレクトリに指定すると、記録済み原票を保持できる。ポータルの製品ビルドは研究用JSを動的読込し、ブラウザー計測では専用Vite previewを起動して終了時に停止する。各方式は約1.8秒のrAF間隔とJSからの描画命令時間を取り、中央値・95パーセンタイルを算出。画像取得のためGPUで描画バッファを保持した。同一ブラウザーで方式を順次切り替えるため、初期値はDLL・シェーダー・モジュールのキャッシュ状況を含む。静止方式のFPSは再描画ベンチマークの値。実ブラウザーの画面更新やGPU完了は、描画命令の返却時間と区別する。全負荷・GPU計時・真のブラウザーメモリはNOT_MEASURED。ChromiumのJS heap指標は粗い参考値。個別効果の正確な制作工数はNOT_MEASURED。

## 環境

Codex CLI／ローカルWindows 11 Home 64-bit 10.0.26300、i7-14650HX（16C/24T）、物理RAM 16,869,351,424 B。RTX 5050 Laptop GPU 32.0.16.2114とIntel UHD 32.0.101.7085をOSで確認。Node 24.20.0、npm 11.17.0、Playwright 1.58.2、Blender 4.5.17 LTS。今回のWebブラウザーのGPUバックエンドは各原票を参照する。実機iPhone SafariはNOT_TESTED。375pxタッチ、812px相当の縦横幅切替はPlaywrightのエミュレーション。

## 転用と次の工程

| 作品 | 評価 |
| --- | --- |
| 020 無限に咲く円の花 | 色・光の強度を調整すれば小円の重なりを追いやすくできる。高Bloomでは隙間が消える可能性を次期検証 |
| 021 素数の星図 | ファーストフレームの星の視認性にL2の控えめな光を試せる。素数と装飾粒子の記号を区別する設計が必要 |
| 022 曲線の織り機 | 光芒を動く補間点のみに限定する候補。データ点と下敷きの線を見分けられるかを測る |
| 023 円の鏡 | 円の反転像にL0/L3を適用済み。主線L1/L2と教材との差分が限定される条件で次期候補 |

最初の採用候補はネイティブCanvas 2DのL2とSVGの主線。L3は鑑賞用、Blender金・ガラスはギャラリー用。Rough.jsは厳密な主線の候補から外して筆跡比較に保留。GPUパスはiPhone実機・電力・長時間の再測定後に判断する。外部サービスの比較は送信内容や費用範囲を承認した後に行う。

## ブラウザー結果

12方式×2エンジンで描画成功。ChromiumではL0–L4、単独効果10件と転用素材4件の画像も保存。両エンジンでPNG・JSON入出力、異常JSON拒否、初期化、リサイズ、初期WebGL無効化、実行中のコンテキスト消失からのCanvas復帰、Three切替時の旧コンテキスト解放、狭幅タップ・キーボード・動き軽減を確認した。各方式の詳細と生サンプルは [Chromium原票](evidence/browser/chromium-results.json)・[WebKit原票](evidence/browser/webkit-results.json)。

数値は初回壁時計ms／rAF回数毎秒／rAF中央値・p95 ms。Playwright Chromium 145.0.7632.6はSwiftShader。Windows WebKit 26.0の公開識別名はApple GPU。実GPUはそこから同定できず、特に軽い条件のheadless WebKit rAFは60を超えるため、物理画面FPSやエンジンをまたぐ性能順位として扱わない。

| 方式 | Chromium 初回／回数毎秒／中央値・p95 | WebKit 初回／回数毎秒／中央値・p95 |
| --- | --- | --- |
| canvas | 0.7／60.0／16.7・16.8 | 0.0／335.4／3.0・3.0 |
| svg | 2.4／60.0／16.7・16.8 | 1.0／168.3／3.0・14.0 |
| p5 | 426.1／60.0／16.7・16.7 | 277.0／86.7／11.0・14.0 |
| paper | 185.1／60.0／16.7・16.8 | 65.0／77.4／13.0・16.0 |
| rough | 41.3／60.0／16.7・16.7 | 30.0／75.3／12.0・17.0 |
| three | 121.7／60.0／16.7・16.8 | 172.0／37.9／21.0・29.0 |
| bloom | 75.5／53.4／16.7・33.3 | 431.0／49.6／20.0・27.0 |
| afterimage | 47.5／55.6／16.7・33.3 | 202.0／47.3／21.0・31.0 |
| post | 106.1／60.0／16.7・16.7 | 305.0／48.5／19.0・27.0 |
| pixi | 194.4／60.0／16.7・16.7 | 390.0／52.8／18.0・23.0 |
| filters | 86.0／60.0／16.7・16.7 | 481.0／52.4／19.0・25.0 |
| shader | 14.0／60.0／16.7・16.7 | 57.0／54.3／18.0・23.0 |

Canvas L4の約60秒連続描画で、rAF p95はChromium 33.4ms、WebKit 50ms。最大33.5msと107ms。中断は観測されなかった。長時間リーク・熱・電池はNOT_MEASURED。静止PNGは約46〜201kB（方式比較）、p5の遅延JSは約1.06MB、Pixi等も初回のみ別chunkを読み込む。GL描画読戻し時のGPU stall警告は記録した。

初回はnpmのTLS信頼ストア差、Viteのpackage.json BOM、Paper.jsの色型、時計境界で問題が発生した。Windowsの信頼済みCA利用、BOM除去、PaperのColor指定、負のrAF相対時刻を0へ丸める変更で順に修正した。Pixiのノイズの提供元を修正し、GPUのみのBloom・RGBSplit・Noise・併用の4方式が画像上で区別できることを確認。WebGL表示のまま狭幅へ縮めたときの480pxバッファ保持も確認した。 [GPU対照](evidence/browser/gpu-controls.json)失敗の行を残し、最終結果は別ファイルで記録した。 [初回結果と中間結果](evidence/trials/)

p5、Rough、Pixi標準の輪郭は単色。SVGとPaperはネイティブの色勾配、Threeは帯の頂点色で表現する。Canvas発光などの領域効果は共通の背景レイヤーにも描く。GPUパスの画質比較は、色処理・パスの違いを含む方式比較として扱う。

別担当の審査で、履歴キャッシュへ退避する通知でもGPU資源を破棄する不具合を検出した。両エンジンの模擬イベントで旧版はコンテキスト消失、修正版は再生を停止したままコンテキストを保持しPNGを保存できた。自然なブラウザー履歴の試行はいずれも再読込で復帰した。実BFCacheの発火はNOT_TESTED。 [旧版の負対照](evidence/trials/history-before-fix.json) · [修正版の正対照](evidence/browser/history.json)

## Blender比較結果と原票

24条件の480px PNGを保存した。材質12種、光・被写界深度・Freestyle・Grease Pencil、Compositor、Eevee/Cycles、アドオンを含む。金を同じ照明と位置で描いた回はCycles CPU 1.420秒、Eevee 40.068秒（初回、試料準備から画像保存までの計測）。Grease Pencilの別プロセスでのEeveeは2.119秒。負荷条件とサンプル数が異なるため、エンジンの速度順位は確定しない。全ケースの時間・ファイル容量は [測定原票](evidence/blender/timings.jsonl)。

- 金は線の縁と影が立体を伝え、ガラスは透明なため暗い部分が背景に溶ける。Fog Glowは比較的均一に光が広がり、Streaksは線の周辺に方向性を加える。 [材質比較](evidence/sheets/blender-materials.png) · [照明・線画比較](evidence/sheets/blender-light-and-line.png)
- Brushstroke Tools 1.2.3をUVのある管に適用してSURFACE_FILL層を追加した。粗い筆致が金属の輪郭を局所的に遮る。Ucupaint 3.0.2でEmerald glazeのレイヤーを生成し、緑の被膜を描いた。実験アドオンの出力は [比較画像](evidence/sheets/blender-addons.png)。アドオン入りの編集プロジェクト原物は依存素材とローカル参照を含むため、隔離領域内に保全した。標準ファイル3点は編集可能な形で提出する。
- 標準プロジェクト3点をBlenderで開き直し、720点の閉じた中心線、半径誤差3.41×10⁻⁸未満、Geometry Nodesの評価済み17,280頂点、レンダー出力の相対パスを確認。作成時のファイルブラウザーのローカルディレクトリを相対化した。 [読戻し原票](evidence/blender/readback.jsonl)
- 追加再現は同じコマンドで `--cases cycles-pearl cycles-ceramic cycles-crystal cycles-wood cycles-ink cycles-liquid cycles-ambient cycles-rim cycles-spot cycles-volume cycles-dof cycles-freestyle eevee-grease`。アドオン試験は別プロファイル、別出力先で `--cases cycles-brushstroke cycles-ucupaint` を指定する。
- 製作用のフレーム連番や動画、GPU Cyclesの種類別測定、Windows外のBlender再現はNOT_TESTED。材質は演出用の近似。

## 工程別の判定

| 工程 | 状態 | 環境・確認範囲 |
| --- | --- | --- |
| A | 実施 | Codex CLI＋GitHub。最新main、ユーザー提示のAGENTS.md方針、README、作品020–023、未完了案件と保全規約を確認。固定版に追跡済みAGENTS.mdはない。 |
| B | 実施 | 公式文書、GitHub、npm配布メタデータとローカル固定依存の台帳。 |
| C・D | 実施 | Node 24と両ブラウザーで共通座標、Canvas 2D、SVG。 |
| E・F | 実施 | p5、Paper、Rough、Three標準と公式パス、postprocessing、Pixiとフィルター、GLSL。PixiのNoiseFilterはPixiJS本体、RGBSplitとBloomは外部フィルター。 |
| G・H | 実施 | Blender 4.5.17 LTSで24画像。標準の三つの編集ファイルを読み戻し。アドオン2本は別プロファイル実適用。 |
| I | 調査 | 公開資料で候補を確認。外部サービス実行はNOT_TESTED。 |
| J・K | 実施 | L0–L4、単独対照、左右比較、設定、再生、原票。描画方式を伏せた版も保存。 |
| L | 限定実施 | Playwright Chromium／WebKit、60秒、375pxタッチ。物理iPhone、長期リーク、発熱・電池、負荷計測は未実施。 |
| M | 実施 | 020–023を選定、023の数式を隔離再利用してL0とL3を作成。 |
| N | PARTIAL | Gitの研究成果物・画像、試験原票、再生成手順とローカル原物。中央規約の重要原票に対する承認済み長期保全先は未確認。独立審査の対象版と実行結果はDraft PRに記録する。 |
| O | 研究提出 | Issue #69と専用ブランチを使用。Draft PRで共有する。 |
| P | 実施 | 暫定候補と実機・性能・次期転用の比較項目を提示。 |

正式CIは保留。基準ワークフローのValidate上限50分、Deploy上限10分を確認した。開始前の残予算、承認済み長期証拠先の確認が不足するため、研究提出HEADはGitHubのcommit-skipを使用する。既存workflow・試験構成には差分なし。中央保全規約v0.3.0と共通記録は [規約固定版](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/79740b1dfb3d9990094f6b847dcf619fc6edcb61/docs/v0.3.0/policy.md) · [Issue #38](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/38)。
