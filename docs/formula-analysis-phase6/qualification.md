# 工程CB・CC　版別受入と端末試験

2026-12-17 JST、ギャラリアのWindowsローカルWORK。統括 `/root`、調査 `/root/audit`。GitHub CLI 2.96.0、PowerShell 5.1、Node.js 24.20.0、Python 3.14.7で固定参照と配置を読み戻した。

## CB　承認、固定対象、技術結果

第6次の16項目の研究実施承認を、#89のレビュー本文と固定レビュー文書で確認した。#89の配布実装は `86cfe5b080377b88316965f600e8945f26a629c3`、tree `55a70d1b46494aa620d1d94b75753b9b9402e6d6`。現在のDraft先端 `6dba7fd6a3fb6277f25ad4fef1d73f637a17d4f5`、tree `990c96785e0f3983093324023e047887f7bfe5f9` にはレビュー記録1件が加わった。第6次の開発上の親は後者、作品と測定の比較対象は前者。各PRは調査時点でopen/Draft。 [所有者レビュー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/89#pullrequestreview-6381197527)・[固定レビュー文書](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/6dba7fd6a3fb6277f25ad4fef1d73f637a17d4f5/docs/reviews/pr-89-20261217-070013-JST.md)

| 先行版 | 固定HEAD / tree | 通常作品の技術範囲と別計測の大量式 |
| --- | --- | --- |
| [第1次 #83](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/83) | `21d8eaa93089646f95423b32064454f75c49e103` / `c3795cb657825ee5a23c96f9be9575bdb39ffbdd` | 猫・蛙の2作品で鑑賞、双方向選択、差分、編集。限定技術完成候補。 |
| [第2次 #86](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/86) | `74201a352538380c2345ef3e985709fa687db14c` / `b394ecf5a975c40f5490f142c0f70d6faa401598` | 7作品、8モード、世代付き履歴。5,000式の時刻更新p95 33.4 msで33.3 ms目標FAIL。 |
| [第3次 #87](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/87) | `8b147127fb2e81826235f71095e6c75c176fae20` / `365401ea77c1ec8c10904b891faf7cea4d2189c6` | 9作品、3工房統合、レンズ、制作過程。5,000式60秒2走の描画時刻発行p95 149.9／150.0 msでFAIL。 |
| [第4次 #88](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88) | `f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce` / `9c1b0e65c50a65d596a68d54d57e3e7fb4a195a2` | 11作品。5,000式60秒2走の描画p95 33.4／150.0 msでFAIL。 |
| [第5次 #89](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/89) | `86cfe5b080377b88316965f600e8945f26a629c3` / `55a70d1b46494aa620d1d94b75753b9b9402e6d6` | 13作品・3工房の技術動作、独立計算30/30を確認した提出版。5,000式60秒2走の描画p95 133.4／133.4 ms、解析133.4／133.5 ms。描画目標FAIL。 |

main `5e5825e4ed5750812de3a210cd9ce3307b4b457c`（tree `48fb6a95e266b731b5d1d70f8e9c2d7f04b02fba`）からこの順で固定版を参照する。配布同一性、技術試験、性能目標、所有者受入、正式保全をそれぞれ記録する。作品の数式数は作品ごとの設計に従う。先行各版の所有者Windows操作、iPhone Safari・VoiceOverおよびMath-Art-Labの物理Linux GPU試験は **NOT_TESTED**。正式CI・長期保全・所有者による正式受入は **HOLD**。 [第5次提出記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/82#issuecomment-7786492398)・[固定配布照合](preservation.md)

## CC　所有者Windows空欄票

既設の版別ショートカットまたは各版 `Studio/Formula-Analysis-Studio.html` を開き、版・HEAD・tree・HTML/ZIP SHA-256を照合する。記録者、日時（時差を含む）、Windowsビルド、実ブラウザー/版、経路、観測・添付参照欄を埋める。表の全項目の初期値は **NOT_TESTED**。Windowsの自動試験や代行クリックと所有者実操作は別の記録にする。

| ID | 適用範囲 | 操作 |
| --- | --- | --- |
| CC-W01～W06 | #83以降 | 版の起動、猫の0→1.776秒、蛙の0→1.820秒、式と作品の相互選択・重なり候補、隔離編集とJSON復元、式または部位の順次生成。 |
| CC-W07～W09 | #86以降 | 浪裏・赤富士とモード、過去時刻・世代の復元、因果の依存と小窓の表示。 |
| CC-W10～W11 | #87以降 | 3工房を往復して作品・式・時刻・ズームを確認。砂脈の暦と灯が描く焦線で時刻比較とレンズの選択。 |
| CC-W12～W13 | #88以降 | 薄明の吊橋と月の幅の実装式、制作再構成の描画順と復元を確認。 |
| CC-W14～W17 | #89以降 | 「二つ星の繭」「影の季節」で連動／個別係数の復元、予測と編集後の比較、不変・変化の表記、制作履歴JSONと時刻復元。 |
| CC-W18～W21 | 第6次 | 版別の導線、式の観測と公式スカウター接続可否・分離、描画経路の切替と既存作品の状態復元、異物・古い世代を拒否した際の表示。未搭載の経路は理由を個票に記録。 |

## CC　iPhone実機票と承認の境界

共通 `ukiyoe-device-record/2`、試験仕様 `ukiyoe-iphone/2` の21項目を版別に維持する。版、HEAD、tree、配布ZIPの実測SHA-256、HTML SHA-256、機種、iOS、Safari、向き、時刻、起動元、実機操作の証拠を対応付ける。四経路それぞれに起動・描画・操作・保存／復元の空欄を持たせる。公開や家庭内ネットワークへの参加を要する操作は対象版・参加端末・公開範囲の確認後に限る。 [共通仕様ソース](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/1af9119e99b922e88c2446a33aec7a39721b4628/research/ukiyoe-motion/edition.mjs)・[試験票の項目](../formula-analysis/iphone-spec.md)・[共通試験の運用研究](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51)

| 経路ID | 実機で分けて観測すること |
| --- | --- |
| `safariLocalFile` | Filesのプレビュー、Safariへの引渡し、起動後の切替・タッチ・保存をそれぞれ記録。 |
| `safariPrivateLanHttp` | 承認済みの家庭内LANにてSafari、ルート限定・版一致。シーク、縦横、復帰、VoiceOverを観察。 |
| `chatgptAttachmentPreview` | 添付の表示、HTML起動、式・タッチ・JSON操作を個別記録。 |
| `safariApprovedHttps` | 承認済みの取得経路で配信版と制限・失効、Safariタッチ、復帰を確認。 |

VoiceOverでは式・曲線・警告の名称、フォーカス順、時刻通知、再生中の操作継続を実機上で観測する。Windows WebKit、モバイル幅、LANループバックはPC上の別試験。第1〜5次の空欄JSONは `test-results/formula-phase6-audit/tickets/`、第6次の試験票は固定配布時の版識別子を結び付ける。PC・端末の初回結果は原票に保持し、追試は新しい票で行う。
