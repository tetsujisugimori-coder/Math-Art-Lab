# Math-Art-Lab 第6次 3工房統合ポータル

デスクトップの **Math-Art-Lab 3工房統合ポータル 第6次を起動**、または展開済み `Studio/Formula-Analysis-Studio.html` を開きます。

1. **雪の軌道**を開き、再生して二つの粒の到着を比べます。**数学的性質を観測**には、数式モデルで予測した到着時刻と接続のずれが出ます。
2. **白夜の航路**を開き、大円弧と緯線の長さを比べます。鑑賞、解析、演出を行き来しながら、同じ作品・数式・時刻・ズームで比較できます。
3. 解析で式を選び、**選択式の変位を精密観測**を実行します。標本最大、数値極値探索、適用できる場合の数学的な保証を確認します。
4. **描画技術を比較**で、選択式の座標をWorkerで照合します。OffscreenCanvasを選ぶと、同じ式の同期描画と画素を比較します。通常の再生は連動しません。

JavaScriptを使わない携帯閲覧は `mobile-guide.html`。物理iPhone用は承認後にSafariキットを使い、承認範囲と試験経路を版に紐付けます。

## ビルド・研究

```text
node research/formula-analysis/build.mjs OUTPUT.html HEAD TREE
node --test docs/formula-analysis-phase6/observation.test.mjs docs/formula-analysis-phase6/works.test.mjs
```

Node.jsとプロジェクト依存のesbuildを使用します。出力に既存名を指定すると書き込みを拒否します。先行版の受入・EAM・TIMEOUTは `qualification.md`、`preservation.md`、`timeout.md`。物理GPUの再試験は `bench-runtime.md`、`bench-linux-rtx.sh`。新作の由来は `works.md`。
