# 工程O・P　確認版の納品と原証拠の扱い

2026-12-13 20:45–20:48 JSTに、ギャラリア・Codex ローカルWORKの台帳担当 `/root/audit` が、統括 `/root` の委任で GitHub CLI 2.96.0 により現行状態を読み戻した。

## 現行規約と今回の許可範囲

- 中央mainは `8b9d830aed4be3790ae771f531c4a09d71326e0f`、tree `6c60690412a97f070713b414e711062bdb45591f`。規約 v0.5.0 は2026-12-10 07:48:22 JSTに発効。差分が定められていない場合は v0.4.0 と案件契約を継承する。GitHubが開発・規約・作業記録の正本。Libraryは台帳上の限定受け渡し、Spaceは索引・研究資料、GitHub Actionsは原物の期限付き回収経路。 [採用PR #43](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/43)・[規約 v0.5.0](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/8b9d830aed4be3790ae771f531c4a09d71326e0f/docs/v0.5.0/policy.md)・[用途別公表台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/8b9d830aed4be3790ae771f531c4a09d71326e0f/docs/v0.5.0/registry.md)
- Drive第1号は Loading Museum の指定Runの既存3原物が対象。第2号は2026-12-13 07:15:48 JSTに発効し、所有者管理・非共有の指定領域に分類済み非機密の一般CI原証拠を新規保存し、保持・取得・復元する用途が対象。受領票、分類、案件契約、直接再取得、全バイト・形式検査が個々の判定を支える。配布用展示ZIPや今回のローカル測定原物は、今回確認した一般CI対象の認定範囲に該当する根拠がない。 [第1号 PR #56](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/56)・[第2号 PR #64](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/64)・[標準許可条件](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/8b9d830aed4be3790ae771f531c4a09d71326e0f/docs/operations/standard-preservation-permissions.md)
- Math-Art-Labの既存案件ETでは、PR #75の旧Run `48408305698` の原物3件の条件付き正式長期保全承認があり、認定先への保存・別担当の直接再取得・全バイト照合・隔離復元を経て3/3の正式成立が記録された。この実績の対象は当該旧Runの3原物。数式解析工房の新規原証拠・配布物に適合する案件別長期保全経路は今回の確認範囲で **HOLD**。 [所有者承認](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7660764481)・[案件受領記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/75#issuecomment-7661008811)・[中央ET結果](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/31#issuecomment-7661091078)
- VaultとArchiveは現行台帳では横断原証拠運用の認定HOLD、同一ボリュームを観測した記録がある。ローカル展開版とZIPが同じPCにある状態は閲覧・オフライン復元経路で、障害領域を分けた長期保全の判定には実際の保管契約と再取得記録が要る。 [用途別公表台帳](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/8b9d830aed4be3790ae771f531c4a09d71326e0f/docs/v0.5.0/registry.md)

## 正式CI

Math-Art-Labは公開リポジトリ。main `5e5825e4ed5750812de3a210cd9ce3307b4b457c` の GitHub Pages workflow は `pull_request` の対象がmain、検証ランナーは `ubuntu-24.04`、npmキャッシュと結果Artifactアップロードを含む。成果物保持は検証結果14日、main向け静的サイト1日。Pagesのデプロイはmainのpushまたはmainでの手動実行について条件が定義されている。Actions APIのリポジトリ設定は `enabled=true`。直近10件は全てcompletedで、直近成功には #75の旧HEADの実行があった。予算・残容量・今回の受領条件はこの観測では未確定。正式CIは **HOLD**。 [固定ワークフロー](https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/5e5825e4ed5750812de3a210cd9ce3307b4b457c/.github/workflows/deploy-pages.yml)・[v0.4.0 §5](https://github.com/tetsujisugimori-coder/git-preservation-gate/blob/8b9d830aed4be3790ae771f531c4a09d71326e0f/docs/v0.4.0/policy.md#5-ciと公開成果物)

Draft PR提出時には、対象の固定HEADを反映したうえで検証の自動起動条件を確認する。正式CI再開時は固定HEAD/tree、当該HEADの重複実行、適用する予算確認、結果保存容量と期限、証拠の受領経路を当該試行に紐付ける。旧Runの結果は固有のHEADとともに参照する。

## 所有者向けの確認経路

| 経路 | 第1次の方式と確認項目 |
| --- | --- |
| Windows ZIP不要 | 単一静的HTMLを既定ブラウザーまたはEdgeで直接開く。配布版HTMLの絶対パス、バイト数、SHA-256、固定HEAD/treeを最終納品記録に記載。 |
| 展開済みフォルダーとショートカット | ギャラリアの所有者が見つけやすい場所。ショートカット名・起動先の同一性を確認し、所定のショートカット経由で実際のページと操作を確認した場合に起動確認をPASSとする。 |
| オフライン配布ZIP | ZIPのバイト数・SHA-256、全メンバーの一覧・CRC・必要なSHA-256、展開結果からの起動を実測。同じ版を識別する外部目録と対にする。 |
| iPhone | 既存の [共通試験票方式](iphone-spec.md) を採用。実機Safariの起動経路はNOT_TESTED。家庭内LAN方式を試す場合、明示的に信頼済み私的ネットワークを選び、指定版HTMLだけを配信して終了後に閉じる。 |
| 本人限定クラウド | 取得・期限・アクセス範囲と案件別の保存/受け渡し条件が確定した媒体を使う。現時点の当該新規配布物の経路はHOLD。 |

制作、所定の場所への配置、配置物の起動確認、所有者による受入、長期原証拠保全はそれぞれ実行時刻と根拠を記録する。原物の受領票には証拠ID、作成主体・環境、HEAD/tree、サイズ・SHA-256、取得期限、保存先認定版、保持期限と責任者、直接取得経路、担当／資格／環境の分離を記録する。公開のGitHub記録には私的なパス、実ファイルID、資格情報、ACL値を含めない。

## 中央Issue #51へ共有する事例

- 第3次は `ZIPの所在確認 → 展開 → サーバー起動 → ブラウザー` が鑑賞経路だった。再納品で展開済みフォルダーとショートカットを設けた。第1次数式解析は `単一HTMLを開く → ブラウザーで操作` を検証候補にする。比較指標は所有者が確認開始するまでの手数と時間、旧チャットからの再到達、取り違えの発見、端末ごとの操作成功率。 [PR #77 再納品記録](https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/77#issuecomment-7651021872)・[中央Issue #51](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51)
- 共通レビュー確認台に渡す最小項目は `repository／PR／HEAD／tree／editionId／閲覧先／閲覧経路の判定／端末試験仕様／証拠参照`。原証拠の保持・再取得はEAM側の受領票を参照する。中央 #55 は現行APIでopen/Draft、初回ブラウザーCIの読込み待ち失敗と修正記録がある。中央の取り込みは研究候補。 [中央 Draft PR #55](https://github.com/tetsujisugimori-coder/git-preservation-gate/pull/55)
- Intelligent UI Museumにはツリー・数式一覧・画面の双方向選択、長式の閲覧、PCと携帯パネルの比較を共有する。Visual Presentation Labには同一曲線の鑑賞・数学表示の切替、生成過程、時刻比較を共有する。実端末の操作時間や評価は観測が取れた版から記録する。 [中央の分担候補](https://github.com/tetsujisugimori-coder/git-preservation-gate/issues/51#issuecomment-7621345272)
