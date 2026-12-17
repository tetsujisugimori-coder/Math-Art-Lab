# CR・CS・DD 版別受入と端末試験

GitHubの先行6件は調査時点でopen・Draft。各版の固定HEAD・treeと配布SHA-256は版別試験票で照合する。後続版の機能や測定は先行版の正式受入に適用しない。[第1〜5次の版別表](../formula-analysis-phase6/qualification.md)・[先行版の配布照合](../formula-analysis-phase6/preservation.md)

| 版 | 受入候補の単位 | 今回の判定 |
|---|---|---|
| #83 | 猫・蛙の鑑賞、相互選択、編集復元 | 正式受入HOLD。既定5秒の既存回帰失敗記録、所有者試験、案件別受領を確認する。 |
| #86 | 7作品、履歴と編集世代 | 正式受入HOLD。#83依存。5,000式の技術FAILとは別に通常作品の所有者試験を判定する。 |
| #87 | 9作品と3工房、制作順 | 正式受入HOLD。#86依存、通常作品、版別復元と所有者試験を確認する。 |
| #88 | 11作品、吊橋・定幅曲線 | 正式受入HOLD。#87依存。指定制作順、描画比較、従来の性能FAILを保持する。 |
| #89 | 13作品、数学的性質の観測 | 正式受入HOLD。#88依存。実装とレビュー追記を分け、P2指摘と結果を個別照合する。 |
| #90 | 15作品と数学的保証、専門観測 | 正式受入HOLD。#89依存。第6次固定のP2-01観測の改変、P2-02未試験GPU経路、5,000式FAILを維持する。 |
| 第7次 | 17作品、反例観測、Worker候補 | 正式受入HOLD。第6次依存。通常作品の確認と大量性能の受入を分ける。 |

第6次固定のHTML・ZIPと納品済み原票目録をWindows上で再照合した。第1次初回Chromium画像3件は既知範囲で未回収。別媒体・未知のバックアップはUNKNOWN。後続生成物を原証拠と置き換えない。

## 端末操作の条件

操作版で作品鑑賞・再生、式と作品の選択、編集と差分、工房間の時刻・ズーム、反例、制作順、停止後の復帰を確認する。第6次「雪の軌道」「白夜の航路」にも個別に記入する。Windowsの自動化試験と所有者操作の記録を分ける。

物理iPhoneには `ukiyoe-iphone/2` を適用する。版・HEAD・tree・ZIPとHTMLのSHA-256、端末・iOS・Safari、向き、タッチ、フォーカス順、VoiceOver、動きの軽減、長時間復帰を記録する。静的HTML、Windows WebKit、携帯幅はそれぞれ別経路。LAN回線を使うときは参加端末、インターフェース・到達範囲、公開時間、終了方法を所有者が個別承認した後に起動する。

## 正式CI・EAM

取得標準 `GPG-CI-LOG-ACQUISITION v1.0.0` に従う。正式CIは版・workflow・対象分岐、公開への影響、予算・重複Run、停止条件、Run/attempt原物の取得と保持、個別承認がそろうまでHOLD。EAM受領は案件別の分類、適用契約、認定保存先、独立読戻し、保持期限を別途確認する。ローカルのハッシュ・CRC照合はローカル保存の証拠とする。[中央規約](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/main/docs/v0.5.0/policy.md)・[取得標準](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/main/docs/operations/EAM-25-Acquisition-Standard.md)
