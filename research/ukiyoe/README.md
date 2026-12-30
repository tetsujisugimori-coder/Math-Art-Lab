# 数式浮世絵工房

葛飾北斎の版画・絵手本を参照した関数グラフ絵画の研究展示。作品は UKI-01〜07 の研究用IDで管理する。制作と検証の正本は [Issue #74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74)。

## 鑑賞

Windows 確認 ZIP を展開し、`START.cmd` を開く。`index.html` をブラウザーで直接開いても鑑賞できる。7作品の表示・数式編集と収録の原画2点はオフラインで使える。所蔵館や GitHub へのリンクはインターネット接続を使用する。

- **完成作品**で絵を鑑賞し、風景画は3段階の精細度、Canvas 2D・SVG、和紙調の演出を選べる。
- **関数グラフ**では左上が原点。選んだ部位の曲線、定義域、制御点または生成式、座標を確認できる。
- **組立**は部位を一段ずつ描く。「前へ」「次へ」「最初から」、自動再生と一時停止、3段階の速度を使える。
- **編集**は作品固有の係数、部位の位置・倍率・角度・透明度・線や色、開曲線の区間を操作できる。追加の放物線は係数と定義域・値域を入力し、更新・削除できる。「初期状態を並べる」で元の画面を表示する。
- **動く浮世絵**には猫、蛙、浪、舞、妖怪を掲載。蛙は着地後に停止する。百面相は編集モードで六つの表情の間を連続変形する。静止画が初期表示で動きは利用者が開始する。

## 作品・原典・数式

原典の作者はいずれも葛飾北斎。各リンクは参照した版または掲載ページ。『北斎漫画』は所蔵館・資料側の図版を参照し、本文に丁番号が明記されない場合は資料上の掲載個所を記録した。画像利用条件を作品ごとに確認し、収録する比較図版は The Met が Public Domain と表示する2件とした。

| 研究ID・作品 | 原典と参照 | 描画部位・数学・編集 |
| --- | --- | --- |
| UKI-01 赤富士 | [富嶽三十六景 凱風快晴、The Met JP9、1830–32年頃、Public Domain](https://www.metmuseum.org/art/collection/search/36490) | 右寄りの山頂、左右で指数を変えた区分陽関数。山腹・雲・樹海の不等式、山頂を動かせる。 |
| UKI-02 弧を描く猫 | [北斎漫画 二編「ねこ」、1815年、すみだ北斎美術館による展覧会資料 p. 5 上段左](https://cdn.kyodonewsprwire.jp/prwfile/release/M104890/202001125617/_prw_PR1fl_1j8U63Y4.pdf#page=5) | 背、首、四肢、尾は連結三次ベジェ。まばたきは余弦の46乗、尾先は正弦。背の反り、目と尾の動きを調整。 |
| UKI-03 百面相 | [北斎漫画 十編「百面相」、1819年、ジャパンサーチ／立命館大学ARC、Leiden RV 1353-43B-10・コマ018の左上段](https://jpsearch.go.jp/en/item/arc_books-RV_1353_43B_10_?info=https://www.arc.ritsumei.ac.jp/images/PB/Scaler/iiif/Leiden!Books!Drawer!1353-43B!1353-43B-10!1353-43B-10_018/info.json) | 同じ顔の三次曲線で眉と口を変形し、眼の楕円半径と額の余弦を調整。表情に左右差を付けられる。 |
| UKI-04 跳ねる蛙 | [北斎漫画 初編の二匹の蛙、1814年、太田記念美術館掲載図](https://otakinen-museum.note.jp/n/n29a8b217ba59) | 放物線の重心、三次式で繋ぐ関節と指、回転楕円の眼。跳躍高と軌道表示を調整。 |
| UKI-05 神奈川沖浪裏 | [富嶽三十六景 神奈川沖浪裏、The Met JP1847、1830–32年頃、Public Domain](https://www.metmuseum.org/art/collection/search/45434) | 波の胴は三次曲線、波頭は正弦と三次式による枝、飛沫は放物線に配した回転楕円。舟を回転・移動して配置。 |
| UKI-06 笠の舞 | [北斎漫画 三編「雀踊り」、1815年、すみだ北斎美術館](https://hokusai-museum.jp/modules/Collection/collections/view/95?lang=ja) | 肩・腰・足の周期運動、三次曲線で膝・袖をつなぐ。身体の振り幅と布の位相差を別操作。 |
| UKI-07 夜の小平二 | [百物語 こはだ小平二、ミネアポリス美術館 56.52.3、Public Domain](https://raw.githubusercontent.com/artsmia/collection/main/objects/65/65734.json) | 頭蓋と指の三次曲線、回転楕円の眼窩、二次式の歯列。骸骨・念珠・蚊帳を選定の根拠とし、顎と頭蓋の伸縮を調整。 |

- [landscapes.mjs](landscapes.mjs)、[animals.mjs](animals.mjs)、[people.mjs](people.mjs) に作品ごとの定義と制御点がある。
- [geometry.mjs](geometry.mjs) が等式・不等式の境界を評価する。三次ベジェは各区間を16分割、楕円は48分割。領域の境界は対応する x 標本を上側と下側で結ぶ。楕円は局所座標で陰関数の境界を媒介表示し、回転と平行移動で配置する。
- [render.mjs](render.mjs) は同一座標列を Canvas 2D と SVG の両方へ渡す。SVG は表示パスの座標を小数2桁で表す。和紙・かすれ・色調は CSS のレイヤーを重ねる。原画図版は原典比較欄の独立した画像要素に置く。
- 数値入力は有限値と範囲を検査する。任意式の文字列評価は使わない。開曲線の開始・終了率は標本列を切り出す。追加の二次式は値域境界との交点を計算して区間を分割する。

## 再現

リポジトリルートで `npm ci` を実行。Node.js v24 を使用した。

```powershell
npm.cmd run dev
npm.cmd test -- --maxWorkers=1
npm.cmd run test:e2e -- e2e/ukiyoe.spec.ts
npm.cmd run build
node research/ukiyoe/package.mjs
node research/ukiyoe/measure.mjs
```

開発版のパスは `/research/ukiyoe/`。本番ビルドは既存サイトと一緒に `dist/research/ukiyoe/index.html` に生成する。ZIP 用の出力は既定で `test-results/ukiyoe-windows/`。Playwright の Windows Chromium・WebKit が必要なのは検証コマンドだけ。

## 記録

[検証・評価報告](VERIFICATION.md) に実測と保留条件、[証拠目録](evidence/manifest.json) に固定した画像、動画、Windows ZIP と測定値を記録する。
