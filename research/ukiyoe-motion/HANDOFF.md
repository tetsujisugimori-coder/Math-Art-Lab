# 第2次制作の実行記録と再開方法

## 対象と固定

- 親 Issue [#74](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/74)。工程 P〜U は [Draft PR #75](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75) と [第1次修正記録](../ukiyoe/RECHECK.md) を参照。
- 第2次は `research/ukiyoe-motion-workshop` 上で制作。基点は PR #75 から、検証対象の最終コミットと tree は Draft PR の固定記録から取得する。第1次の版は `../ukiyoe` に残っている。
- 最新の進捗、手元の検証と正式 Actions の識別子、独立審査コメントの参照先は親 Issue と各 PR で更新する。

## 個別工程の環境と担当

Windows 11 x64「ギャラリア」の同一 PC を使用。並行エージェントは別の実行主体だが同一ハードウェアを共有する。

| 工程 | 実行主体 | 使用ツール・成果 |
| --- | --- | --- |
| P〜U | Codex CLI 統合担当 | Codex CLI 0.175.0、Git 2.53.0.windows.1、Node 24.20.0、Playwright 1.58.2。第1次の同期、軌道、原典、既存差分の点検 |
| V | 統合担当・鑑賞工房担当 | AIによる鑑賞、HTML、Canvas 2D／SVG、JSON／CSV採録。人間の評価は未収集。[評価票と観察](STUDY.md) |
| W・AC・AD・AEの工房実装 | Codex 映像・鑑賞UI担当 | Node 24.20.0、Vite 7系、esbuild、Playwright 1.58.2。数式編集、キーフレーム、端末票、ポータブル版。[操作方法](README.md) |
| X・Y・Z | Codex 版画・性能担当 | Canvas 2D、SVG、Chromium／WebKit、Node、Playwright。バージョンと環境は各実測JSON。[演出](print/README.md) ／ [描画比較](bench/README.md) ／ [ツール比較](bench/TOOLS.md) |
| AA・AB | Codex 短編映像担当 | Node 24.20.0、Chromium 145.0.7632.6、Three.js r180、FFmpeg 7.0.1 Playwright build 1011。[制作方式と記録](films/README.md) |
| AEの統合・保全 | 統合担当 | Vite、Git、GitHub CLI／GitHub連携、Python 3.14.7のzipfile。第2次の動作確認と証拠目録 |

## 再開手順

1. 親Issue、PR #75、第2次DraftのHEAD・treeとActions状態を確認する。別作業のファイルを保つため専用worktreeを使用する。
2. `npm ci`、`npm run typecheck`、`npm run build`、`npm test` を実行する。ソース版・配布版に対して `smoke.mjs` を実行し、プレーヤー単体は `films/verify.mjs` を使用する。映像を再生成する場合は制作ノートを参照する。
3. ベンチマークは映像生成や全体回帰と時間を重ねずに実行する。現行予算・停止設定・容量・重複・保存先の条件を確認してから正式CIを起動する。
4. `node research/ukiyoe-motion/package.mjs test-results/ukiyoe-motion-windows` で起動ファイル一式を作る。ZIPを組む場合は `python research/ukiyoe-motion/zip_evidence.py <新しいZIPパス> --pack test-results/ukiyoe-motion-windows --report <新しいJSONパス>`。保存済みの原証拠を上書きしない。
5. iPhone実機での確認は[試験票](STUDY.md#adiphone実機用の検査票)から再開する。Windows WebKit は別環境の記録。

## 承認・保全

正式Actionsの実行前に、現行の予算残、上限による停止、ストレージ、同時実行、対象HEAD・tree、証拠の保存条件を確認する。祖先の正式CIは参照に使用し、修正版や第2次の合格として継承しない。

第2次の長期保全は中央規約 v0.5.0 を参照。Git上の素材・目録とWindows確認ZIPはこのDraftから取得できる範囲。正式保存に必要な保管先の実効権限、保持期限、原証拠の独立再取得は別に確認する。Pages公開、限定受入は条件が揃うまでHOLD。
