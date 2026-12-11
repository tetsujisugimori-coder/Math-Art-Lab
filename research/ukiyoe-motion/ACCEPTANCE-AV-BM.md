# 第4次の受入調査

対象の第1次 `bda9781`、第2次 `c52880c`、修正候補 `880eb60`、第3次 `1af9119` はレビュー時点の固定版。今回の候補は第2次修正候補の後続とし、第4次の工房制作とは別に扱う。

## 浪裏の描画と操作

ギャラリアの Windows で、Playwright Chromium 145.0.7632.6 と WebKit 26.0 を使用。旧版 `462771b`、固定 `bda9781`、鑑賞モードへ既存24fps上限を延長した試作を比較した。基準main `5e5825e` には当該工房のソースが存在せず、浪裏の直接比較は非該当。既存作品の共通試験は別に比較する。

- 固定版PC幅1320・DPR 1の高精細手動時刻更新中央値は Chromium の Canvas 3.2 ms、SVG 5.85 ms。Windows WebKitは5.0 ms、6.0 ms。前者は同一の時刻変更からJSハンドラー終了までの観測で、GPU描画完了や物理表示周期はUNKNOWN。
- 固定版の Canvas 幅×高さはPCで821×508（DPR 1）、1642×1015（DPR 2）。携帯幅390では350×216、700×433。高精細と簡略画の固定時刻画像も別に収録した。幅1320・DPR 1の同一エンジン内で、旧・固定・上限試作のPNG/SVGは同一SHA-256だった。
- 12条件すべてで独立した短い手順の描画方式選択と端点からの再生復帰を観測した。先行の複合試験で発生した30秒経過を解消したという判定は行わない。従来ログでは描画方式選択と、すでに選択を通った後の再開待ちに別々の失敗箇所がある。
- 同じブラウザーコンテキストで2枚を操作しても、各条件で切替時の `visibilityState` は両方 `visible`。実際の非表示、復帰フォーカスの判定はUNKNOWN。Chromiumでは処理長とイベント到達観測を保存し、Windows WebKitのLong Tasks APIによる観測は未成立。

再現ツールは `tools/ukiyoe-wave-diagnostic.mjs`。引数は新規出力先、旧版の展開先、固定版の作業ツリー、24fps試作の作業ツリー。

`tools/ukiyoe-three-axis.mjs` の平面試作は同じ解析点列を使用し、各時刻で平面メッシュとストロークを再構築する。高精細時の入力点12,557、Canvas/SVGと異なり線幅相当が省かれた線253。Chromium SwiftShaderの中央値は再構築・描画呼出し30.30 ms、PNG読戻し57.25 ms。Windows WebKitは56.00 ms、38.00 ms。PNGも保存した。変換費用と描画呼出しを含むため、バッファを再使用する3D実装との順位付けはしない。

## 既存回帰

開発版の8件は020が2件、022が1件、002の後始末が1件、021が1件、015が1件、浮世絵が2件。本番版の5件はFourierが2件、002の後始末・012・015が各1件。追加の同一条件対照は `tools/ukiyoe-regression-diagnostic.py` で、基準mainと第1次の対象試験だけを選ぶ。原失敗結果は別に保管する。

追加対照では両版のビルド、020のChromium・WebKit、022、015の携帯幅開発レイアウト、本番の002後始末を通過した。開発の002→020引継ぎでは両版で画素比較が失敗した条件があるが、失敗幅はmainの375pxと候補の390pxで異なった。新規作品差分による失敗とは確定していない。

本番WebKitでFourier 2件と012は両版で通過。015の停止対照のみ今回の候補で失敗し、停止後の期待17に対して83まで進んだ。mainでは通過。同じ015の実装・試験ファイルに差分はなく、本番ルートのVite設定差分への帰属は未確認。停止ボタン操作到達から状態更新までの追加観測が必要。

021の `>500` は導入コミット `448c835` で追加された。画素のR/G/Bがそれぞれ150を超えた数で、表示した1229個の素数や座標の一致とは別の条件。縮小時には複数の星の画素が重なる。導入時仕様は既知件数と座標および描画舞台の条件を説明するが、500の数値の導出は確認できない。先行同条件で実測460が両版に出たため、しきい値を維持する。

## 媒体環境対照

FFmpeg 9.1の動画試験パターン192×108・2.5秒と、7秒の既存作品を比較した。FFprobeの媒体構造とブラウザーのイベント、SHA-256、HTTP応答を別々に記録した。各 `canPlayType` はMIMEおよび指定したコーデック文字列に対する応答。実媒体のプロファイルとレベルはFFprobeの欄を参照する。

- Windows WebKitでH.264合成対照の同じバイトは `file:` から再生・一時停止・シーク・速度2倍・終端・ループを観測できた。Canvas画素はファイルオリジンの制約でUNKNOWN。localhostの適正MIME/Rangeでは試行1でMediaError 4、試行2で観測期限超過。7秒のH.264作品は両試行でMediaError 4。
- Windows WebKitのVP8、VP9、HEVC、AV1は作品と合成対照のlocalhostでMediaError 4。206応答と `probably` の能力宣言があっても再生できない条件を確認した。H.264とVP8の適正MIME・Rangeなし、および汎用MIME・Rangeありも加えた。
- ChromiumはRange付きでH.264／VP8／VP9／AV1の合成対照と作品を再生し、画素変化・一時停止・シーク・速度・終端・ループを確認。HEVCはMediaError 4。H.264とVP8のRangeなし対照ではシークが観測期限超過。
- 両ブラウザーでAPNGとアニメーションWebPの画素変化を複数時刻の画面キャプチャから観測した。動画のタイムライン操作は非該当。数式再生は別経路で動作する。
- Windows Media FoundationにMicrosoft H264 Decoder MFTの登録を確認。ブラウザーが実際に選択したデコーダー、HEVC／VP9／AV1の利用可能なOSデコーダー全体はUNKNOWN。LAN、Ubuntu、iPhone Safari、VoiceOverはNOT_TESTED。

再現ツールは `films/media-matrix.mjs`。引数は新規出力先、FFmpeg、FFprobe、既存の形式比較用メディアディレクトリ。合成対照に絵画資料・個人データは使わない。Ubuntu公式CIの `verify.mjs` はChromium/WebKit両方を必須のままとする。

## 正式CI候補

既定ブランチの専用workflow登録を読み戻せるまで、この候補の `workflow_dispatch` は正式起動しない。起動前に、同じ承認済みHEAD/tree、既存runと再試行範囲、当月予算・停止設定・使用量・ストレージ、原証拠の保存先・保持を確認する。公開とマージ承認は既存運用で別に扱う。

- workflow全体を同時1件とし、`cancel-in-progress: false`。GitHub既定では待ち1件が新規待ちに置き換わり得る。保護するのは実行中の先行run。開始時に同一HEAD/treeの別runが完了済みなら、run IDの大小を問わず重複の高負荷試験を防ぐ。承認済みの再実行は元runの失敗jobを指定し、attempt別に保存する。単一job内の個別工程だけの再実行はローカル診断で使用する。
- 固定HEAD/tree、run ID、attempt、jobの論理キーとAPI上の数値IDをゲートで記録。ゲート、依存・型・ビルド等、ブラウザー・媒体、配布の4段階で成果物を送る。試験失敗後も独立した工程を実施し、最後に必須工程と4段階それぞれの保存結果を集約する。工程の時刻・終了結果・stdout/stderrのバイト数とSHA-256を照合し、欠損、別attempt、タイムアウト、送信失敗は非PASS。
- 自前の時間制限はゲート開始から16分30秒で試験を打ち切る。workflowの20分上限の中に後処理の余裕を取り、アップロード保証はしない。強制取消、ランナー消失、通信断の際に届かないデータは未回収。Actions成果物は14日設定で、長期保全の承認・保持とは別に確認する。
- ローカルの故障対照では期限後終了、失敗後の配布続行、原ログ、欠損、別attempt、偽PASS、保存失敗、使い切った予算、二重保存拒否を確認した。正式GitHub Actionsでの20分上限・競合・原証拠回収はNOT_TESTED。

参考資料。 [GitHub Actionsのconcurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) · [手動起動の条件](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) · [Windows H.264 Decoder](https://learn.microsoft.com/en-us/windows/win32/medfound/h-264-video-decoder)
