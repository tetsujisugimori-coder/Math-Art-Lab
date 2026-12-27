# Math-Art-Lab 第5次 3工房統合ポータル

ギャラリアのデスクトップで **Math-Art-Lab 3工房統合ポータル 第5次を起動** を開きます。展開済みの `Studio/Formula-Analysis-Studio.html` も直接開けます。

1. **二つ星の繭**を開き、**数学的性質を観測**を選びます。再生して、二葉の輪郭が接触し、一つにつながるときの距離積を観察します。
2. **影の季節**を開き、再生位置を春夏秋冬に進めます。影の端と年周曲線を選択すると、太陽の高度や投影位置を観察できます。
3. **薄明の吊橋**で、数式一覧から手前の主索を選びます。式の詳細を開き、懸垂線の基準係数を編集します。連動編集を切り替えると、固定点と接続ずれを別々に確認できます。「この作品の編集を基準へ」で復帰します。
4. **月の幅**では、支持線・接点、接線・法線・曲率を調べられます。外周の半幅を個別に変更し、幅と支持線への接触の判定を比較できます。
5. **制作を観る**でキーフレームに注記を付け、制作順JSONを保存できます。**描画技術を比較**では、選択式のWorker座標照合と合成データの研究を実行できます。

静的な携帯版は `mobile-guide.html`。Safariの実機使用は対象版を確認し、所有者承認済みの接続方法から実施します。設定・制作データの保存先はブラウザーで選びます。

## 再生成

```text
node research/formula-analysis/build.mjs OUTPUT.html HEAD TREE
node --test docs/formula-analysis-phase5/observation.test.mjs docs/formula-analysis-phase5/works.test.mjs
```

ビルドには Node.js とプロジェクト固定の esbuild が必要。出力に既存ファイル名を選ぶと書込みを拒否します。性能とLinuxの手順は `bench-reproduction.md` と `bench-linux.sh`。承認待ちの範囲と試験票は `qualification.md`、`preservation.md` と配布目録にあります。
