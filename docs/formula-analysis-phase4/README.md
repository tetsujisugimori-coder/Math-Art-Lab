# 数式解析工房・3工房統合ポータル 第4次

Windowsのデスクトップから **Math-Art-Lab 3工房統合ポータル 第4次を起動** を開きます。展開済みのフォルダーからは `Studio/Formula-Analysis-Studio.html` を直接開けます。

1. **薄明の吊橋**を開きます。数式解析工房で主索か吊材を選び、動作解析で時間を動かします。係数編集では入力中に波及経路が現れ、適用後に同じ式時刻の観測結果が表示されます。
2. **月の幅**を開きます。回転中も距離が一定な上下の測定線を確認します。制作過程では部位を選び、追加順を移動し、基準順と並べます。制作順JSONの読込時にモデル世代を照合します。
3. **数式アート演出工房**で数式窓を開きます。描画時刻、数式の表示値の時刻、A/B比較の時刻を確認できます。技術研究の入口で合成対照とWorker応答順を試せます。

## 再生成と試験

`npm ci` 後、リポジトリのルートで実行します。固定版の再生成時は `OUTPUT` の後にHEADとtreeを指定します。

```text
node research/formula-analysis/build.mjs OUTPUT.html
node --test docs/formula-analysis-phase3/phase3.test.mjs docs/formula-analysis-phase4/phase4.test.mjs docs/formula-analysis-phase4/originals.test.mjs
```

## 配布と試験の範囲

- `mobile-guide.html` はJavaScriptなしで読めます。
- Windows側の `START-SAFARI-TEST.cmd` は、個別承認済みの自宅LANで実行します。iPhoneでの操作は版目録のHEAD、tree、ZIP SHA-256および共通試験票 `ukiyoe-iphone/2` に記録します。起動キットはローカルWi-Fi用です。
- 正式CI、長期保全、実機の個別操作、正式受入、Draft解除・マージ・公開は承認待ちです。旧版の不具合と性能未達はそれぞれの版に帰属します。

[作品台帳](originals.md)・[受入条件](qualification.md)・[証拠保全](preservation.md)・[共同研究](sharing.md)・[技術設計](implementation.md)
