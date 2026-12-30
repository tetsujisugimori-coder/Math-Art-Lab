# 第2次研究 Q〜AD 作業ログ

作業日 2026-12-09 JST。基準main `5e5825e4ed5750812de3a210cd9ce3307b4b457c`。第1次研究の固定HEAD `c7b67ecac492a3590cc50c8476226bfbf3e6eadf` はこのmainを親に持つ。固定tree `0f432539372d6462a4d38ca1dede2d9752f23245`。第2次研究の差分は `research/rendering-studio/` に置く。

| 対象 | 実行環境・主体・ツール |
|---|---|
| Q、AC、AD | Codex実装担当、Windowsローカルのギャラリア、Git 2.53.0、GitHub CLI 2.96.0、GitHubコネクタ、PowerShell 5.1.26100.9818、Python 3.14.7 |
| R、S、T、W、AB | 同担当と同PC、Node 24.20.0、Playwright 1.58.2、Chromium 145系、Windows WebKit 26系。各実測版とANGLE識別子は原票、GPU温度等は `nvidia-smi` のPC全体値 |
| U | Codex別セッションのAI評価者1名。固定の匿名PNG5点の目視。所有者向け画面は実装担当が自動操作を検証 |
| V、Y、Z、AA | 同実装担当、Node 24.20.0、Canvas 2D、SVG、WebGL/GLSL。転用の生成と数理試験はNode、PNGはChromium |
| X | 同実装担当と同PC、Blender 4.5.17 LTS build `2f5ec98689b8`、Cycles CPU/OptiX、Eevee、Geometry Nodes、Blender同梱FFmpeg |

実行中に `codex --version` でローカルCLI `0.174.0` を確認した。作業の実行面はCodexローカルのコマンドツール。Work Cloud、Work Localへの処理移管は未実施。

## Q・AC 正式CIと長期保全

開始時のリモートmainとDraft PR #70のHEAD、ローカル固定コミットの親とtreeを照合した。第1次研究は95点・17,865,647バイトをGit blobから再取得し、目録記載のSHA-256とバイト数が全件一致、Blender画像24点、`.blend` 3点。対象GitHub Actions runは0件。PR本文と提出コメントに別担当の限定技術審査記録がある。正式Submit review一覧は0件。 [PR #70](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/70) · [照合原票](evidence/phase-one.json)

既存のPages workflowはmain向けPRにValidateを起動し、mainのpushまたは明示起動にデプロイを許す。研究ルートは製品ビルドや既存の単体・開発・本番E2Eの対象外。研究用の数理・設定・描画・入出力・代替表示・媒体試験はこのディレクトリに追加した。正式CIを承認後に行う場合、審査済みtreeと試験時のcheckout treeを照合し、skip指定を解除したコミットを使う場合は親・tree・差分と必要な審査範囲を再記録する。 [GitHubの実行スキップ仕様](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs)

GitHub上で本リポジトリはpublic、既存Pagesは有効。main SHAの成功Run `47695692125` を確認した。開始照合時はqueued 0、in_progress 0。期限内のArtifact API一覧は333件・28,328,781,651 B。会計上の残り枠は別途確認が必要。個人課金使用量APIはHTTP 404で認証スコープ不足と表示された。現行予算、残額、予算超過時の停止設定、有効な保全先、ACL、保持期限はUNKNOWN。第1・2次の正式CIはHOLD。 [公開成功Run](https://github.com/tetsujisugimori-coder/Math-Art-Lab/actions/runs/47695692125)

中央規約v0.3.0はPR #25で発効、この案件にはIssue #69の適用指定に従う。コードと公開できる研究提出物はGitで追跡する。重要な原フレーム、未編集ログ、保全の独立再取得は案件の保全先に対して評価する。発表用媒体の公開Git参照と、重要原物の承認済み保存を区別する。 [中央規約の固定版](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/79740b1dfb3d9990094f6b847dcf619fc6edcb61/docs/v0.3.0/policy.md) · [横断進捗記録 #38](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/38)

## U 条件を伏せたAI評価

| 図版 | 美しさ | 高級感 | 独創性 | 数式の視認性 | 装飾の適切さ | 完成度 |
|---|---:|---:|---:|---:|---:|---:|
| A | 5 | 5 | 4 | 4 | 5 | 5 |
| B | 4 | 4 | 2 | 5 | 5 | 4 |
| C | 3 | 1 | 1 | 5 | 4 | 3 |
| D | 4 | 3 | 5 | 3 | 2 | 4 |
| E | 3 | 3 | 2 | 5 | 4 | 3 |

独立AI 1名の個別評点。動きはNOT_TESTED、人間評価0名。Aは光点と疎らな金粒で視線が巡り、Bは発光が輪郭を保った。Dでは多色の帯のうちどれを円周として読むかが曖昧になった。芸術性の客観的順位には使わない。 [個別所見](evidence/blind-ai-01.json) · [割当対照](evidence/blind-key.json) · [所有者向け評価画面](review.html)

## R GPU・描画性能

第1次研究の固定worktreeに保持された既存distで単位円L2・480pxを12方式×4プロファイル×各3回比較した。比較対象のソースworktreeが固定HEADで追跡差分なしであることを確認した。初回はその方式への最初の切替、その後にウォームアップを挟む。例として同じGLSL方式の初回描画と、各1.8秒区間3本の各分位点の中央値を示す。

| プロファイル | 初回描画 ms | rAF 中央値 ms | p95 ms | p99 ms | 250ms超の合計 |
|---|---:|---:|---:|---:|---:|
| Chromium / Intel UHD D3D11、32.0.101.7085 | 128.2 | 6.10 | 6.40 | 12.00 | 0 |
| Chromium / RTX 5050 Laptop D3D11、32.0.16.2114 | 147.1 | 6.10 | 6.40 | 12.10 | 0 |
| Chromium / SwiftShader Vulkan | 107.6 | 90.90 | 97.00 | 254.50 | 2 |
| Windows WebKit 26.0 / 公開識別名 Apple GPU | 252.0 | 38.00 | 52.00 | 58.00 | 1 |

Windows WebKitの物理アダプターはUNKNOWN。数値にはブラウザーの初期化、並行作業、JavaScript処理、rAFスケジューリングが含まれる。OS再起動直後の冷間値、GPU命令の完了時刻、ディスプレー上の実FPSはNOT_MEASURED。Windowsホストの描画負荷が重なったため、端末一般の速度順位には使わない。

第2次の硝子WebGLを描画したChromiumの全プロセスCPU時間から、24論理CPUの機械全体容量に占める割合を計算した。Intel 1.92〜3.10%、RTX 2.24〜3.56%、SwiftShader 23.03〜26.13%。3区間ずつの作業セット、プライベートメモリと環境を原票に収録。NVIDIAの使用率、VRAM、温度、消費電力はホスト全体。Intelの個別使用率・VRAM・電力、各描画処理への電力帰属はNOT_MEASURED。 [全方式とサンプル](evidence/browser-bench/) · [集計](evidence/metrics-summary.json) · [プロセスとGPU原票](evidence/browser-resources.json)

同一フレーム72のBlender時間はCycles CPU 1.13／0.88／0.88秒、RTX OptiX 8.60／6.95／1.22秒、Eevee 24.38／0.34／0.16秒。Eeveeは16サンプル、Cyclesは6サンプルで材質処理が異なる。RGBの8bit RMSEはCPU基準でOptiX 0.872、Eevee 12.881。Eeveeが使った物理アダプターの個別同定は未測定。 [Blender原票](evidence/blender/) · [画素・全フレーム監査](evidence/media-audit.json)

## T 5分・15分・30分

Canvas墨とWebGL硝子を、ギャラリアの別Chromiumプロセスで同時に再生した。両方ともIntel UHDが選ばれたプロファイル。記録中に別のソフトウェア描画とBlender負荷も存在した。5、15、30分に再生とフレーム数の増加を確認し、30分後に各8回の再生・停止、素材・描画方式・プリセット・画面幅の切替を実行した。両方とも停止後にフレーム数が固定し、GPU解放4件を記録した。

| 方式 | 5分の累計描画 | 15分 | 30分 | 30分のrAF p95 / p99 | 最大間隔 | 250ms超 |
|---|---:|---:|---:|---:|---:|---:|
| Canvas 2D／墨 | 16,098 | 46,272 | 94,300 | 6.6 / 12.1ms | 2,327.3ms | 36 |
| WebGL／硝子 | 16,100 | 46,035 | 94,068 | 6.6 / 12.1ms | 4,242.3ms | 37 |

長い間隔を観測したため滑らかさはPARTIAL。JS heapは5分の約5.8MBから30分の約25MBに増加した。診断器が全rAF間隔の配列を保持するため工房と計測器の増加は分離できていない。NVIDIA全体の167標本は0〜31%、0〜884MiB、44.78〜50.69℃、3.22〜14.15W。背景負荷を含むので工房のGPU使用率や電力に帰属できない。評価区間は各30分までで、恒久安定性は未確認。履歴往復では通常再読込み、実BFCacheはNOT_TESTED。 [30分原票](evidence/long-02/) · [最初の起動失敗](evidence/long/)

## X 映像と制作データ

《光輪》はRTX 5050 OptiXで160フレームを描画。連番の全PNGを640×400で復号し、黒画面なし。MP4は各80サンプルで欠落パケットなし。Chromiumで2本とも終端まで再生した。MP4/H.264とWebMを提供する。Windows WebKitでは両形式を指定したページでreadyState=0のままタイムアウトし、再生FAIL。コマ送りの静止フレームは両エンジンで表示を確認した。 [Chromium動画原票](evidence/chromium-04/report.json) · [Windows WebKit動画原票](evidence/webkit-04/report.json)

選択した `.blend` をBlender 4.5.17で開き直し、元の721点、成長中の評価済み492頂点、完了時8,652頂点、相対レンダー先を確認した。曲面背景の別試作は処理が長くなり、OptiX 50枚、CPU 24枚で中断した。本提出の短編は160枚そろった初回の環境を使用。 [全フレーム原票](evidence/blender/render-OPTIX.jsonl) · [読戻し](evidence/blender/blend-readback.jsonl) · [曲面背景の比較静止画](evidence/blender/sweep-study.png)

## Q〜ADの判定

| 工程 | 判定 | 成果と未完事項 |
|---|---|---|
| Q | HOLD | 固定版と95点照合PASS。正式CI予算・承認済み長期保全先が未確定 |
| R | PARTIAL | 4ブラウザープロファイル、12方式、3反復、Blender 3方式。Intel固有の資源値、Windows WebKitの実アダプター等は未測定 |
| S | NOT_TESTED | iPhone実機。試験票・計測ページのデスクトップ自動動作は確認済み |
| T | PARTIAL | 両方式が各30分到達。長時間フレームを観測。無負荷時の再計測と実BFCacheが残る |
| U | PARTIAL | 匿名五条件、AI1名、6項目、単独効果6条件。人間とAIの動画評価が残る |
| V | PARTIAL | 優先4系列と星雲。水彩・油彩、石木陶、生命体、ホログラムの制作が残る |
| W | PASS | 共通数学素材5系列、基準と演出、材質・強度・背景・照明切替と保存 |
| X | PARTIAL | 立体作品、短編2本、制作データ、全フレーム監査を完了。Windows WebKitの動画再生FAIL |
| Y | PARTIAL | 020〜023の隔離版と画像4点。原版全操作・教材の完全同等性は未試験 |
| Z | PASS | 5つの研究プリセット、版付きJSON入出力、例と設定検証 |
| AA | PASS | 複数素材と4転用例で共通モデル・アダプターの最小試作を使用 |
| AB | PARTIAL | 工房1〜3、作品ギャラリー、立体データと短編。実機・Windows WebKit動画が未受入 |
| AC | PARTIAL | ローカル試験、固定候補、証拠目録。正式CIと承認済み長期保全はHOLD |
| AD | HOLD | 第1次、第2次、工房MVPを研究候補として提示。限定マージ・本番公開には別の受入が必要 |

既存製品ファイルの差分はゼロ。既存テストの並列実行では4件タイムアウトし、ワーカー1の同条件アサーションで36ファイル・452件がPASS。既存製品ビルドはPASS。研究数理・設定は5件PASS。基準mainのルートに `LICENSE` / `COPYING` は観測されなかった。外部依存を追加していない。正式な公開配布条件は所有者判断。 [既存回帰の原票](evidence/trials/original-production-regression.json) · [Chromium操作証拠](evidence/chromium-07/) · [Windows WebKit操作証拠](evidence/webkit-07/)

初回固定候補の独立審査では、021に曲線向け効果を設定できても表示が変わらないことを確認した。対象素材に対応した効果だけを選べるようにし、設定JSONに同じ検証を適用した。SVGの照明と、021を含む点群の再生でも変化を確認する試験を追加した。GPU性能と30分の記録は初回候補の実測。素材021・SVGの変更後も記録済みの測定値を再ラベルせず保持する。 [初回審査](evidence/independent-d14d824.json) · [初回の指摘](evidence/trials/point-material-effect-01.json)

## 転用候補と受入境界

Issue #71へ転用候補として、墨と和紙、曲線からの筆跡生成、金糸の方向反射、Geometry Nodesの曲線成長、照明とカメラを分けた短編を記録する。骨格・関節、キャラクター形状、鳥獣戯画の制作は着手HOLD。

研究版の受入候補は、同一数式の4系列、工房最小構成、隔離作品、立体短編。既存作品への正式採用、限定マージ、Pages公開、長期保全の承認はHOLD。 [Issue #69](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/69) · [Issue #72](https://github.com/tetsujisugimori-coder/Math-Art-Lab/issues/72)
