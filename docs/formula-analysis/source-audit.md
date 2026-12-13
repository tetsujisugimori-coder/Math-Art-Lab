# 工程A　既存7作品と第3次比較工房の数式構造

2026-12-13 20:41–20:44 JST、ギャラリアの Codex ローカルWORK。工程A担当 `/root/audit` は、統括 `/root` からソース調査を委任され、Windows NT 10.0.26300.0、PowerShell 5.1.26100.10248、Git 2.53.0.windows.1、GitHub CLI 2.96.0、Node.js 24.20.0 を使用した。Codex CLI のインストール済み版は 0.177.3。GitHub API の読み取り、固定ソースの静的読解、Node での既存モジュール呼び出しを実施した。

## 調査対象と同一性

| 対象 | APIで読み戻した固定版 | ローカルとの照合 |
| --- | --- | --- |
| [PR #75・第1次](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75) | `bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3` / tree `1dbab97d64c8168e464dd5c3ed7802c13ab75459` | 既存隔離worktreeの `animals/catalog/geometry/landscapes/people/render/studio.mjs` 7件は Git オブジェクト一致。対象パスの `git status --short` は空。 |
| [PR #77・第3次](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/77) | `1af9119e99b922e88c2446a33aec7a39721b4628` / tree `f71d115bc0cc9e1e3f20dd95f47dec4ac6c5b010` | [再納品記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/77#issuecomment-7651021872) の展開物から、比較工房 `.mjs` 10件と造形 `.mjs` 6件の実バイトを Git blob ID と照合。16/16一致。造形6件は #75 でも同一 Git blob。 |

## 描画経路と分類

`works → parts → part.make({time, level, ...values}) → shapes → SVG / Canvas` が第1次の描画経路。`shape.source` は作者が付けた表示文、`shape.parameters` は丸め済みの表示文字列、`shape.domain` は評価区間のメタデータ。`sample` が実行するコールバック、制御点、時刻依存パラメーターが実際の座標の出所である。表示文だけの取り込みで評価器を再構築すると、区分式の分母、端点補正、丸め、変換手順を失う。たとえば赤富士の `fujiEquation` は概略であり、実際には左右斜面の正規化と接続値に `summit(473, peak)` と `summit(522, peak)` を使う。 [造形の共通関数](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/geometry.mjs#L11-L103)・[赤富士の稜線](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/landscapes.mjs#L16-L23)

| 分類 | 固定ソースで確認した処理 |
| --- | --- |
| 明示関数 `y=f(x)` | `graph(fn,lo,hi)` が `(x,fn(x))` を標本化。`area(top,bottom,lo,hi)` は上下2境界を標本化して結ぶ。赤富士の山腹や雲、蛙の水面・基準軌道、浪裏の沖波や白線に使用。 |
| 媒介変数表示 | `oval` は `u∈[0,2π]` の sin/cos と回転・移動で楕円を描く。`ink` は `u∈[0,1]` の3次ベジェを接続する。蛙の姿勢補正済み軌道は `frogPose(t,jump)` から `(x(t),y(t))` を標本化。 |
| 陰関数・極座標 | 調査対象の**形状評価経路**では `F(x,y)=0` の求解器と `r=f(θ)` 評価器は確認できなかった。楕円の不等式は説明文で用いられるが、実評価は媒介変数による輪郭標本と塗りつぶし。cos/sin を使う楕円評価は媒介変数表示として扱う。 |
| 区分関数 | 赤富士 `topFuji` は473、522で分岐。浪裏 `crestFinger` の根元高さは `u=.55` で分岐する配置規則で、爪の輪郭はベジェ。蛙の飛行進捗は `clamp`、しゃがみ・着地は範囲制限付き smoothstep。 |
| ベジェ・多項式・三角関数 | ベジェは1区間ごとに4制御点から三次Bernstein基底で評価。放物線、三次smoothstep、周期的な輪郭・配置・動作も実装される。sin/cos が配置や色の計算に現れる場合、その式の用途は輪郭評価と別に記録する。 |
| 座標変換 | `transform` が原点または指定中心のまわりで拡縮・回転し平行移動。舟の再配置、蛙の全身、妖怪の頭部などが使用。蛙の手足はさらに局所制御点も変わる。旧 `transform` は結果座標を返し、実行した変換の構造を個別に保存しない。 |
| 手動指定座標・制御点 | 猫の頬・耳、浪裏の大波と舟、人物の頬、妖怪の頭蓋に手指定のベジェ制御点。`polygon` と `segment` の頂点・端点も指定値。手動入力点を起点とする描画として台帳化し、曲線評価と両方の由来を残す。 |
| 標本列・補間 | `ink` は区間ごと16分割、`oval` は48分割、`graph` は既定56分割、`area` は既定72分割。作品から別の分割数を指定できる。SVG/Canvas描画では点列を直線で結び、閉輪郭の継ぎ目に閉路を使う。`editShape` のトリムは開曲線の標本列スライスで、関数の再評価による定義域編集とは異なる。 |
| 描画効果・外部素材 | 色、線幅、不透明度、塗り、アンチエイリアスは描画設定。#75の赤富士・浪裏の参照JPEGは原典比較用。主要絵柄の座標生成コードはそれを読み込まない。#77には別経路の動画・立体展示がある。 |
| 使用中の式と追加式 | 旧工房の `quadratic` は利用者が追加する放物線。標準状態での7作品の構成式数には含めない。一方、蛙の基準放物線と補正済み軌道は元から実装された表示オプションで、既定 `trail=0` では描画形状ゼロ。 |

## 作品別台帳

Nodeで固定モジュールの `buildScene` を既定値、`time=0`、追加・編集・非表示指定なしで評価した。層数と形状数はともに実測。形状1件は複数のベジェ区間や上下境界を含められるため、数式インスタンス数としては扱わない。

| 作品 | 層数 / 形状数（精細度順） | 実際に使う部位・生成処理と動作 |
| --- | --- | --- |
| UKI-01 赤富士 | 6 / 32、11 / 78、13 / 244 | 上空の水平帯、三角関数の上下境界を持つ雲、区分関数の稜線、三次ベジェの雪・山肌、周期式の樹海と反復楕円。`peak` は作品の係数。#75の山は時刻非依存、#77の雲の移動と光は後段で追加。 [landscapes.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/landscapes.mjs#L5-L98) |
| UKI-02 弧を描く猫 | 9 / 86 | 足元15、奥脚2、尾2、胴3、毛並み36、頭・耳9、目6、鼻口ひげ12、地色1。耳・頬・口・ひげはベジェ、目は6楕円。目の縦半径と尾の一部制御点は時刻依存。口とひげは固定。背の反りは `arch` で調整。 [animals.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/animals.mjs#L9-L97) |
| UKI-03 百面相 | 9 / 83 | 衿の多角形、顔・眉・鼻・口のベジェ、しわの余弦、回転楕円のまぶたと瞳。`mouth/open/brow/eye/tilt` が形状を変え、プリセット切替はUIが係数を補間する。 [people.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/people.mjs#L8-L109)・[係数補間](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/studio.mjs#L265-L280) |
| UKI-04 跳ねる蛙 | 8 / 98 | 水辺42、軌道0、影1、奥手足12、胴3、手前手足13、顔26、地色1。`frogPose` が放物線の高さにしゃがみと着地を加える。胴と顔は局所形状を保持して全身変換、手足は局所制御点も変化、影は中心と半径が変化。手足は同一座標の太線を重ねる例を含む。 [animals.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/animals.mjs#L98-L218) |
| UKI-05 神奈川沖浪裏 | 13 / 77、15 / 159、16 / 304 | 水平帯、遠景富士と雪、周期関数の沖波、複数ベジェの大波・白面・巻き込み、区分式で配置された波頭の爪、回転楕円の飛沫、舟3艘。精細度2で `mainWave` 1、`middleWave` 2、`foamCrown` 1、`foamFingers` 21、`foamRibs` 18、`spray` 23。舟は共通図案から変換、各19形状。時刻は爪先と飛沫にも入る。 [landscapes.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/landscapes.mjs#L100-L225) |
| UKI-06 笠の舞 | 7 / 84 | 腰・肩・足の三角関数運動と、足袋の移動、裾・袖のベジェ制御点と位相差、頭部・笠の形状。`energy` と `cloth` が動作に入る。「放物線に近い」笠は描画コードではベジェ。 [people.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/people.mjs#L115-L224) |
| UKI-07 夜の小平二 | 8 / 160 | 同心楕円の夜気、肩・頭骨・指のベジェ、眼窩・念珠の楕円、二次式で配置する歯、蚊帳の手指定境界と格子。`ghostPose` が頭部群を移動・拡縮・回転し、顎・指の局所計算にも時刻が入る。 [people.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/bda9781be1182bdd77ce6c8b5c1cb71ffb1759b3/research/ukiyoe/people.mjs#L230-L322) |

## 第3次比較工房の後段処理

比較対象は赤富士・蛙・浪裏。`mapTime` が秒から位相を決定し、`valueAt` が指定時刻のキーフレーム値を直線・smoothstep・保持で計算する。その結果を `createFrame` が `buildScene` に渡す。素材の `phase`、作品入力 `artTime`、キーフレーム評価の秒を区別する必要がある。 [project.mjs](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-comparison/project.mjs#L63-L175)

| 後段 | 分類 |
| --- | --- |
| 赤富士の雲、浪裏の波体と舟、蛙の基準軌道モード | 評価済み座標への部位変換。蛙の `base-path` は胴・手足・顔の位置を補正し、Canvas上に基準軌道とマーカーも描く。 |
| 浪裏の飛沫限定 | 静止シーンの `spray` 層を時刻付き評価の `spray` 層で置換。形状評価の時刻入力を部位に限定する。 |
| 奥行き・生成過程 | 奥行きは層別の移動。生成過程は既存点列の部分表示と描画層の開示。式の数や元の定義域を増減したものとしては数えない。 |
| カメラ・構図 | `createFrame` の `view` は `scene` と別。`paintFrame` が最終Canvasへの合成時に倍率・位置・縦横比を適用する。 |
| 光・紙 | `lightScene` は塗り・線色を混色。`paperTexture` は決定的な粒テクスチャと移動する放射グラデーションを描く。 |
| 立体・動画 | 浪裏の立体用データは `export-wave` が評価済み `buildScene` の点列を出力。映像は別途の書き出し・再生経路。 |

[比較工房の描画](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-comparison/render.mjs#L21-L215)・[立体への出力](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-comparison/relief/export-wave.mjs)

## 数値対照と適用順

- 猫の左瞳の第12標本 `u=π/2` の y は、既定係数で時刻 `0 / .37 / 1` に対し `238.6 / 232.396 / 238.6`。縦半径 `6.6×(1−.94)` と中心 `232` から求めた期待値にも一致した。係数 `blink` の固定中に時間式の評価結果が変わり、周期末に形状が元へ戻る。
- 蛙の `t=.52`, `jump=1` は飛行進捗 `.5`。期待値 `x=249+274/2=386`、`y=318−138=180` と `frogPose` が一致。しゃがみ・着地補正はともにゼロ、姿勢角は約 `−.04 rad`。
- #77赤富士の静止モードでカメラだけをパンした。0秒と7秒の `scene` は構造比較で完全一致。`JSON.stringify(scene)` の UTF-8 SHA-256 は `19cc60ea2eaa56b38a7dbbb183ac7a7e9bb1e675fdf77abb79461463f7bb69b0`。`view.x` は `−70 → 70`、倍率は `1.22`、`view.y` は `0`。
- 第1次の優先順は猫、蛙、浪裏、赤富士。猫の静的な顔と時間依存する目・尾、蛙の局所制御点と全身変換を最初の対照にする。浪裏の区分配置と多要素対応、赤富士の明示区分式とカメラ・光を後続の対照にする。第1次の新工房で実際に公開する適用範囲は、実装と試験結果の台帳を参照する。

工程Aの7作品・第3次比較工房のソース調査と既存モジュールによる上記対照は **PASS**。この判定範囲は既存ソースの調査。新工房の機能、独立受入、実機、保全状態は各工程の証拠が必要。
