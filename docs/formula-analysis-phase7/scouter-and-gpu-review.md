# 観測の照合とLinux物理GPUの判定

## CUの固定第6次対照

対象は [PR #90の固定成果 `04da777`](https://github.com/tetsujisugimori-coder/Math-Art-Lab/tree/04da777018a74f948586673c501e0d373f07509b) の実受信モジュールとLinuxスクリプト。P2-01の合成対照は識別情報を維持した状態で、値 `1 → 9999`、単位、経路、根拠、状態を一項目ずつ変更した。各変更が旧受信を通過した。読取りを複製すると2行返り、観測済みを未観測へ差し替えた場合も受理された。P2-02は固定LinuxスクリプトのNode判定部分をそのまま実行し、ブラウザーの合成RTX 5060情報に対しWorker結果が `NOT_TESTED` でも終了0になることを再現した。どちらも合成対照で、現場のデータ変更、Linux物理実機の実行を観測した記録はない。[第6次レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/90#pullrequestreview-6383677439)

## Math-Art-Labの受信契約

`math-art-scouter/2` の受信側へ渡す照合基準は、受信側が固定ソースと自分の作品・式・編集世代・表示条件を使って求めた同じ時点の完全な観測である。受信パケットから照合基準を作ってはいけない。識別子だけの基準では観測を受け付けない。版、表示、式、時刻、観測番号の照合後に、各行の値、単位、測定経路、根拠、状態、その他のスカラー項目を確認する。値は同一モデル・同一スナップショットの数値として照合する。未知の行、重複、欠落、異なる対象や内容があれば受理を拒否する。

照合基準に存在する未観測の行は `unobserved` に保持する。未観測行に数値が付いた場合や欠測が観測済みに変わった場合は拒否する。閉形式による証明は説明と根拠を持つ。数値の観測がない証明行は汎用Scouterの数値欄に送らない。受信コネクターは観測・描画の照合に通った数値だけを汎用ランタイムに送り、返却する読取りに元の経路と根拠を保持する。この局所契約は、外部当事者の認証や署名付き配信を認定しない。

## Visual Presentation Labとの対応

[VPL #23](https://github.com/tetsujisugimori-coder/visual-presentation-lab/issues/23) に記録された現行の[Scouter Studio第7次 Draft #31](https://github.com/tetsujisugimori-coder/visual-presentation-lab/pull/31) は固定HEAD `8500ee2121c873b9fd71e2ad10a6df9174aafc41`、tree `37bfb4b331a61068f4153adecd2367fdbd718c1a`。このtreeの `ScouterV6Core.createRuntime` は汎用の表示・処理、`MathArtScouterV7.receiver` は旧#88の吊橋の固定読取りを扱う。後者の固定作品・式・要素・世代・単位・出典と、A=0秒、B=5秒、x=380の契約を確認した。許容差 `10⁻⁹` はこの固定サンプルの受信仕様に属する。Math-Art-Labのライブ観測v2はここで固定サンプルへ変換しない。[固定読取りアダプター](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/8500ee2121c873b9fd71e2ad10a6df9174aafc41/research/scouter-studio-v7/math-adapter.js) [汎用SDK契約](https://github.com/tetsujisugimori-coder/visual-presentation-lab/blob/8500ee2121c873b9fd71e2ad10a6df9174aafc41/research/scouter-studio-v6/SDK.md)

共同研究では、Math-Art-Labが作品モデル、専門観測の意味、独立再計算の根拠を管理し、VPLが汎用表示・世代・操作状態を管理する。将来の共通契約では独立参照の取得元、明示した適用範囲ごとの数値許容差、未知・欠測の扱い、欠落や重複の失敗理由を受領票に記録する。既存契約への変更提案はVPL側で別途審査できる。

## Linux判定

`bench-linux-rtx.sh` は要求した件数・DPR・方式・標本数を実結果と照合する。物理GPU比較の必須方式にメインの頂点式、WorkerのOffscreen WebGL座標、WorkerのOffscreen WebGL頂点式を含める。各DPRのブラウザーWebGL2・Worker能力と、各Worker実行の同じ物理RTX 5060のレンダラーを求める。生結果の `NOT_TESTED`、Worker識別なし、他GPU、欠落は完全PASSの根拠にならない。`gpu-verdict.json` に欠落・失敗を保存し、完全PASSは終了0、失敗は1、PARTIALまたはNOT_TESTEDは3を返す。制御された合成結果の試験と物理機での試験は別記録とする。

## 共同研究への投稿案

> Math-Art-Lab 第7次の合成対照で、同一の版・式・時刻でも値、単位、経路、根拠、状態に差がある観測を旧受信が受理することを再現しました。受信側が別に作る完全な期待観測と照合し、欠落・重複も拒否するローカル受信を追加しました。基準にある未観測は数値へ変換せず保持します。VPL第7次の固定吊橋サンプルにおける値・単位・出典・時刻・順序の照合を確認しました。汎用ウィンドウと固定サンプル、ライブ専門観測の契約は個別に扱い、次の共同研究では参照の取得元と許容差の明記を提案します。
