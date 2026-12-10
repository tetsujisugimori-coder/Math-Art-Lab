# 第2次「版と時間」の配布・検査

## 動画検査

`node research/ukiyoe-motion/films/verify.mjs <新規レポート.json>` は収録素材のサイズ・SHA-256と、Chromium・WebKitの実再生を検査します。動画寸法、時間、シーク後の画素、再生時計を個別に記録します。必須の FAIL・TIMEOUT・UNKNOWN・NOT_TESTED が残ると終了コードは1です。Playwright WebKitの互換制約に対する受入上の免除は設定していません。

蛙のH.264補助版は第2次WebMを固定フレームで再エンコードした比較候補です。7秒・24fpsの168フレームと元の760×470を維持します。`--mp4=research/ukiyoe-motion/films` で単独検査できます。動画を開けない場合は、工房で再試行、蛙の別形式、数式再生を選べます。

専用ワークフローは手動起動専用とし、固定HEADとtreeを入力して照合します。GitHub Actionsの手動起動には既定ブランチ上でのワークフロー登録が必要です。候補ブランチ上の変更だけで登録されることはありません。同じrefの重複は新規実行で取消し、実行時間上限は20分です。正式実行は所有者承認と当月予算・停止設定・容量・保全先・競合実行の確認を別途要します。

## 配布版と外部目録

1. ソースをコミットし、`node research/ukiyoe-motion/package.mjs test-results/<新規展開先>` で展開版を生成します。
2. `python research/ukiyoe-motion/zip_evidence.py <配布ZIP> --pack <展開先> --edition <外部目録.json> --report <ZIP検査.json> --previous <先行配布版ID>` で新規ZIP、CRC・内部一覧、外部目録を作ります。
3. 所有者は展開前に Windows PowerShell の `Get-FileHash -Algorithm SHA256 <配布ZIP>` で外部目録の `zipSha256` を照合します。ZIP内の版識別情報はソースHEAD・treeと試験仕様版を示します。ZIPのSHA-256とバイト数は外部目録に記録します。
4. PCは展開先の `START.cmd` で開けます。家庭内Wi-FiではPCで `START-LAN.cmd` を起動し、同じWi-FiのiPhone Safariからコンソールに表示されるLAN URLへアクセスします。LAN配信にはPC側にNode.jsが必要です。試験後はコンソールを閉じます。
5. 「iPhone 実機用の試験票」で同梱ZIPに対応する外部目録を指定し、端末・OS・Safariの版と観測を記録します。部署・端末管理に従って目録JSONをiPhoneから選択できる場所に持ち込みます。記録したJSONは同じ版で照合できます。異なる版の結果、旧試験票、不足情報は現在の入力欄に反映しません。

第1次の先行ZIPと第2次の先行ZIPは既存の固定資料を参照してください。新パッケージの試験結果は作成元のHEAD/treeと配布物IDに結び付けます。Windows Playwright WebKitとiPhone Safari・VoiceOverは個別に記録します。
