# iPhone実機試験票　数式解析工房 第1次

**今回のiPhone実機結果は NOT_TESTED。** Windows上のWebKitや携帯幅の結果は実際に操作したブラウザー・環境名で記録する。

2026-12-13 20:46–20:48 JST、ギャラリアの Codex ローカルWORKで担当 `/root/audit` が GitHub CLI 2.96.0 と Git 2.53.0.windows.1 を使用。第3次比較工房 #77の固定HEAD `1af9119e99b922e88c2446a33aec7a39721b4628`、第4次 #81の固定HEAD `b674e8c176da70fe0a98c066a3d43ef343094ffc` の `research/ukiyoe-motion/edition.mjs` は、APIで同じ blob `4dd5d76c8c2960c68cb200bc92691a81c33aac13` と確認。#77の展開版も `git hash-object --no-filters` で同一だった。 [試験票の実装](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-motion/edition.mjs)・[中央との識別共有](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7598610848)

## 共通方式と固定版の結び付け

試験仕様 `ukiyoe-iphone/2`、配布仕様 `ukiyoe-distribution/1`、試験票スキーマ `ukiyoe-device-record/2`。識別ピンは `editionId, researchId, head, tree, testSpec, editionSpec, pullRequest`。HEADとtreeは小文字16進40桁、PR番号は正の整数。外部目録に `zipSha256`（小文字16進64桁）、`zipBytes`（正整数）、`createdAt`（ISO 8601）を加える。配布HTMLのSHA-256も外部目録に追加し、ZIPから復元したHTMLと表示端末へ渡したHTMLを同定できるようにする。`repository, session, trial` は共通識別の追跡欄として保存する。 [固定版の比較ルール](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-motion/edition.mjs#L1-L61)

1. 試験対象の配布HTML、外部目録、元ZIPの組を用意する。最終コミットで確定するHEAD/tree/PR番号は配布生成時の外部記録に入れる。コミット自身を識別する値をそのコミット内の正本に自己参照で埋め込む必要はない。
2. PCで元ZIPの `Get-FileHash -Algorithm SHA256 -LiteralPath <ZIP>` と `(Get-Item -LiteralPath <ZIP>).Length` を測り、外部目録と照合する。`browser-file-sha256` はブラウザーがファイル全体を測った時、`operator-provided-sha256` はPCの測定値を人が記録した時に使用する。配布元との不一致は `MISMATCH`、実測値不足は `UNKNOWN`。iPhoneで受け取るHTMLの照合も、使用した経路・測定主体を記録する。
3. iPhone実機の端末機種・iOS・Safariの版／確認できたUA、起動経路、開始と終了時刻を記録し、下表の対象操作を行う。`PASS`・`FAIL`・`TIMEOUT`・`UNKNOWN`・`NOT_TESTED` から各項目を選ぶ。実装範囲外の項目は共通互換のため `NOT_TESTED` を保持し、理由を observations に記録する。
4. `recordId` には128ビットのランダム値を16進で使用する。同じIDでの内容相違を検知した場合は双方を保全する。試験票JSONと目録を保存し、別場所から読み戻し、固定版の全項目と元ZIPの実測値に一致することを確認する。既存工房のブラウザー内ZIP検証・ローカル保存の実装は参照元。今回の単一HTMLの試験記録も同形式の外部試験票で管理できる。 [第3次の実機UI](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-comparison/device.mjs)

## 操作と期待観測

| 共通キー | 数式解析工房の具体的操作 |
| --- | --- |
| `safari`, `edition` | 所有者の取得経路で起動、固定版とZIPの実測照合、作品切替。エラー画面や途中のファイルプレビューも記録。 |
| `touch`, `orientation` | 鑑賞・数式・動作の各表示をタッチで切替。曲線から数式、数式から曲線を選択し重なり候補を変更。縦→横→縦で選択・現在時刻・式を見失わないか確認。 |
| `formula`, `keyframes`, `longPlayback` | 再生、一時停止、停止、コマ送り、シーク、再生速度、2時点比較。動作途中の同時刻へ複数経路から移り、描画と係数が一致するか確認。連続再生は時間を記録。 |
| `svg`, `canvas`, `three`, `webm`, `mp4` | 実際に採用された描画・メディア経路を確認。対象外は理由を記録。 |
| `background`, `tab`, `memory` | 実タブ／ホーム画面を経由し復帰。表示、操作、音の有無、時刻の変化を記録。メモリは利用できる実機計測法と権限が明らかな場合に値を記録。 |
| `reducedMotion`, `voiceOver`, `keyboard` | 動きの軽減設定、VoiceOverでの作品・式と現在の動作状態の読み上げ、利用できる外付けキーボードでのフォーカス・操作を実機で確認。 |
| `restore`, `ticket`, `evaluation` | 編集を保存して再読込み、同じ状態と原型復帰を確認。外部実機票を保存・再取得し、版を確認。鑑賞評価を記録する場合は対象作品・固定版・時間位置を添える。 |

## 空の試験票テンプレート

以下の `null` は未記入欄。実際の識別値が揃ったものを配布版に結び付いた試験票として扱う。2026-12-13 20:50 JSTに固定版の検証器へ読み込み、共通21キーと初期値の一致、未記入票 `UNKNOWN`、合成目録の一致 `MATCH`、treeを変えた対照 `MISMATCH` を確認した。

```json
{
  "schemaVersion": "ukiyoe-device-record/2",
  "recordId": null,
  "when": null,
  "environment": null,
  "repository": "tetsujisugimori-coder/Math-Art-Lab",
  "session": null,
  "trial": null,
  "observations": "iPhone実機未実施",
  "edition": {
    "editionId": null,
    "researchId": "formula-analysis-studio",
    "head": null,
    "tree": null,
    "testSpec": "ukiyoe-iphone/2",
    "editionSpec": "ukiyoe-distribution/1",
    "pullRequest": null,
    "zipSha256": null,
    "zipBytes": null,
    "htmlSha256": null,
    "createdAt": null
  },
  "zipVerification": null,
  "results": {
    "safari": "NOT_TESTED",
    "touch": "NOT_TESTED",
    "orientation": "NOT_TESTED",
    "formula": "NOT_TESTED",
    "webm": "NOT_TESTED",
    "mp4": "NOT_TESTED",
    "canvas": "NOT_TESTED",
    "svg": "NOT_TESTED",
    "three": "NOT_TESTED",
    "background": "NOT_TESTED",
    "tab": "NOT_TESTED",
    "memory": "NOT_TESTED",
    "longPlayback": "NOT_TESTED",
    "reducedMotion": "NOT_TESTED",
    "voiceOver": "NOT_TESTED",
    "keyboard": "NOT_TESTED",
    "keyframes": "NOT_TESTED",
    "restore": "NOT_TESTED",
    "edition": "NOT_TESTED",
    "ticket": "NOT_TESTED",
    "evaluation": "NOT_TESTED"
  }
}
```
