# HANDOVER-STATE — 橘貓接星星（orange-cat-stars-catch-20261229）

> 本檔為本專案唯一總帳；每次階段完成即更新。**嚴禁寫入密碼、金鑰、憑證或未遮罩個資。**
> **交接驗證：通過**（開工必讀、派工證據、規格與三閘門獨立評分、弱掃、雙端截圖、部署連結、備份回復點與工廠檢查皆齊備）。

## 1. 開工必讀勾選（缺一不開工）
- [x] `factory/FACTORY-README.md`
- [x] `factory/SECURITY-AND-MODELS.md`
- [x] `factory/QUOTA.md`
- [x] `factory/LOCALE-TERMS.md`
- [x] `factory/AUTOMATION.md`
- [x] `factory/SCORING.md`
- [x] `factory/DISPATCH.md`
- [x] `factory/DELIVERY.md`
- [x] `factory/supervisor-registry.md`（確認自己身分，不憑感覺搶角色）
- [x] 補充必讀：`factory/HANDOVER.md`、`factory/SUPERVISOR.md`、`factory/SDLC-DEVSECOPS.md`、`factory/TECH-STACK.md`、`factory/IDEA-TO-SPEC.md`、`factory/ZERO-TECH-TEST.md`、`factory/templates/*`

**開工前強制檢查（沒讀登記不准開工）**：
- [x] 已執行監督者登記程式檢查（確認 `factory/supervisor-registry.md` 存在且已讀取）
- [x] 已執行監督者選擇程式檢查（兩位監督者：最強/額度最高/穩定/不同家族/實測通過）
- 檢查證據（指令/結果摘要）：見下方「開工前檢查實跑紀錄」（兩項皆 exit 0 PASS）。
- 本次身分（工廠監督者/專案監督者/工人/臨時召集人）：**工人＋本會話統籌紀錄者**（`openrouter/deepseek/deepseek-v4.1-flash-1214`，Orca 主會話 `ses_d3e364b5fffenqGvcefv2B7MtI`）。工廠監督者與專案監督者分別由 `openrouter/particle-ai/particle-1:free` 與 `opencode/iceman-free` 獨立擔任；本會話不兼任任何評分角色，所有規格與三閘門分數皆由工廠監督者獨立產出。
- 登記檔最後更新時間（從 registry 抄錄）：2026-12-29 21:25 Asia/Taipei

### 開工前檢查實跑紀錄
- `python3 factory/preflight_registry_check.py --repo-root . --handover projects/orange-cat-stars-catch-20261229/HANDOVER-STATE.md` → **PASS**（`handover_registry_checked_box`、`handover_registry_read_box`、`handover_identity_recorded` 全 PASS；原始輸出 `evidence/preflight-registry.log`）。
- `python3 factory/supervisor_selection_check.py --repo-root . --handover projects/orange-cat-stars-catch-20261229/HANDOVER-STATE.md` → **PASS**（兩位監督者已選定、不同家族、有實測／額度／穩定證據；原始輸出 `evidence/supervisor-selection.log`）。

## 2. 基本資訊與隔離範圍
- 專案名稱與路徑（僅操作本資料夾，忽略其他 `projects/`）：橘貓接星星／`projects/orange-cat-stars-catch-20261229/`
- 專案類型：軟體工具（手機網頁小遊戲）
- 規模與啟用的 SDLC 模組：輕量｜啟用 M1–M6，選配 M8 效能／多語系預留、M11 隱私（僅本機儲存）
- 技術模組：前端靜態單頁（HTML5 Canvas 2D + Web Audio API + 原生 ES Modules）、Node 內建測試、無後端、無資料庫、無 AI 推論、GitHub Actions + GitHub Pages
- 隱私等級：**T1 一般公開**（無個資、無帳號、無金流、無追蹤；最高分與音效偏好只存本機 `localStorage`）
- 模型起手式：免費優先（限 T1）
- 工廠版號（開案版本 ／ 目前同步版本）：2.2.0 ／ 2.2.0
- 最後更新時間（含時區）：2026-12-29 21:26 Asia/Taipei
- 目前狀態：**已完成交付**（三閘門 PASS、GitHub Pages 上線、交付伺服器已開啟）

## 3. 角色與派工證據（須不同模型，嚴禁兼任）
| 角色 | 模型名稱 | 來源／環境 | 子會話／視窗 ID | 連通／煙霧測試 | 圖片辨認實測 |
| --- | --- | --- | --- | --- | --- |
| 工廠監督者 | `openrouter/particle-ai/particle-1:free` | OpenRouter（免費池） | 規格審查＋最終三閘門：`ses_d3e1eff13ffeyHvoD0Q7tR5jiP`；煙霧：`ses_d3e268948ffeEcYIegyR5iQgqF` | `SMOKE_OK`（cost 0）；規格 78→85→92→**97 PASS**；三閘門 **95／97／96 PASS**（cost 0） | 未實測（無固定測試圖；以客觀 DOM／尺寸、對比腳本、截圖與代碼審查輔助，已註記限制） |
| 專案監督者 | `opencode/iceman-free` | OpenCode 內建（免費） | 煙霧 `ses_d3e35fdb1ffe3vS3VcaDJLBVez`；角色確認 `ses_d3e3492e4ffeKIjjKkGmG6qJ8P`；SDD 撰寫 `ses_d3e31f462ffevn9QA46HdcHpV1` | `SMOKE_OK 6*7=42`（cost 0）；完成 SDD v1.3 正文＋附錄 A/B/C 共 37,251 字（cost 0） | 未實測 |
| 工人 | `openrouter/deepseek/deepseek-v4.1-flash-1214` | OpenRouter（Orca 主會話） | `ses_d3e364b5fffenqGvcefv2B7MtI` | 主會話實際完成全部程式（engine／renderer／audio／storage／i18n／main）、測試、弱掃、E2E、截圖與部署；備援工人 `opencode/deepseek-v4.1-flash-free` 煙霧 `SMOKE_OK`（`ses_d3e35d7b8ffebvIXqnOQSpcVnk`，名目 cost 0.0018） | — |
| 美術檢查員（選配） | 尚無（待固定測試圖） | — | — | `factory/supervisor-benchmark/images/` 無測試圖，無法實測 | — |

- 專案監督者規格撰寫：`SDD.md` 由 `opencode/iceman-free`（`ses_d3e31f462ffevn9QA46HdcHpV1`）撰寫正文與附錄 A、B、C，共 37,251 字；工人僅依 `LOCALE-TERMS.md` 將表頭「項目」改為「欄位」、將「數據」改為「資料」等在地用語，未改規格內容。
- **規格閘門評分：97 分 PASS**（門檻 95），由工廠監督者 `openrouter/particle-ai/particle-1:free`（會話 `ses_d3e1eff13ffeyHvoD0Q7tR5jiP`，cost 0）獨立評分：目標達成 39/40、品質與清晰度 19/20、驗證與測試 20/20、合規與安全 19/20；歷程 78（初評）→ 85（v1.1 附錄 A）→ 92（v1.2 附錄 B）→ **97 PASS（v1.3 附錄 C）**。證據：`evidence/spec-gate-result.json`、`evidence/spec-gate-factory-supervisor*.json`、`evidence/sdd-author-iceman*.json`。
- **可派工：是（dispatch allowed）**。派工開始時間：2026-12-29 21:02 Asia/Taipei；工人：`openrouter/deepseek/deepseek-v4.1-flash-1214`（本會話 `ses_d3e364b5fffenqGvcefv2B7MtI`）；任務：依 SDD v1.3 實作全部程式、測試、弱掃、截圖與部署，完成時間 21:24。
- **三閘門獨立評分**：工廠監督者 `particle-1:free` 於 `ses_d3e1eff13ffeyHvoD0Q7tR5jiP`（cost 0）依實跑證據評分：**派工 95 PASS、驗收 97 PASS、交付 96 PASS、overall_pass=true**；證據 `evidence/final-gates-result.json`、`evidence/final-gates-factory-supervisor.json`。
- 交接／換模紀錄（因額度耗盡／逾時）：Gemini 工廠監督者 `agy usage` 0%／`RESOURCE_EXHAUSTED 429`、`opencode/flint-v1.1-free` 429（`retryAfterMs=4176000`）、`opencode/nemotron-3.5-lightning-free` 與 `openrouter/recursive/flint-v1.1:free` 大型審查逾時、`opencode/deepseek-v4.1-flash-free` 後續 429，皆依 `QUOTA.md` 自動切換並記於 `factory/supervisor-registry.md`；原始錯誤與新模型煙霧結果見該檔「來源與模型連通性實測紀錄」。
- 召集人檢查複核結果：工廠監督者已於規格閘門與最終三閘門獨立複核，無兼任。
- 交接失敗已試方法與原始錯誤（若無填「無」）：OpenCode 免費池 429 與大型審查逾時後，改用 OpenRouter 免費池 `particle-1:free`（SMOKE_OK cost 0，完成審查）；另 `openrouter/recursive/flint-v1.1:free` 120 秒串流未完成、`opencode/nemotron-3.5-lightning-free` 工具後 429（`retryAfterMs=4167000`）；詳見 registry 實測紀錄。無停擺等使用者。

## 4. 三閘門評分表與退回紀錄
| 階段 | 評分（0-100） | 門檻等級 | 結果 | 扣分原因／分類（模型能力・指令不清・標準過嚴・工具限制） | 證據路徑 |
| --- | :---: | :---: | :---: | --- | --- |
| 規格閘門 | **97** | ≥95 | **PASS** | 78→85→92→97，依工廠監督者要求 4 輪補強（非放寬標準） | `evidence/spec-gate-result.json` |
| 派工閘門 | **95** | L2（≥93） | **PASS** | 目標 38/40、品質 19/20、驗證 19/20、合規 19/20；扣分：備援工人僅 SMOKE_OK 樣本、無 art 固定測試圖、背景快取改造未事前風險評估、registry 原始錯誤摘要可再強化 | `evidence/final-gates-result.json` |
| 驗收閘門（含弱掃） | **97** | L2（≥93） | **PASS** | 目標 39/40、品質 19/20、驗證 20/20、合規 19/20；扣分：效能僅 Chrome 159 headless 雙視窗、`?debug=1` 條件式除錯分支、15 條未覆蓋防禦分支未列報告、缺低分再玩不覆寫最高分專屬斷言 | `evidence/final-gates-result.json`、`evidence/coverage-uncovered-branches.json` |
| 交付閘門（含手機截圖） | **96** | L2（≥93） | **PASS** | 目標 39/40、品質 19/20、驗證 19/20、合規 19/20；扣分：部署後驗證未自動化進 Actions、報告未附截圖雜湊、本機伺服器常駐未設到期、回滾僅定義未演練 | `evidence/final-gates-result.json`、`evidence/deployed-check.json` |
| **工廠監督者總評** | — | — | **overall_pass = true** | 三階段皆達 L2 門檻 93；無 hard gate 缺漏 | `evidence/final-gates-result.json` |

- **獨立評分證據**：所有規格與三閘門分數皆由非工人的工廠監督者 `openrouter/particle-ai/particle-1:free` 於獨立會話 `ses_d3e1eff13ffeyHvoD0Q7tR5jiP` 產出（非工人自評、非同一模型、非同一會話），證據 `evidence/spec-gate-result.json`、`evidence/final-gates-result.json`。
- **工人任務退回／重做紀錄**：正式三閘門第一次即全部 PASS（95／97／96），工人任務重做次數 **0**。規格閘門 4 輪屬規格補強（78→85→92→97），非工人實作退回。
- **工人內部品質修正（誠實揭露）**：第一次本機 E2E 79/81 未過—手機 DPR2 無頭 Chrome 僅 33.84fps、測試腳本重試未處理 `ending`。工人將靜態背景快取至離屏圖層、修正 `ensurePlaying` 等待結算後重跑 **108/108 PASS**、量測提升至 **60.12fps**（`evidence/e2e.log` 最終版）。無偽造證據或放寬門檻。
- **硬閘門檢查（任一「否」＝自動退回，不算完成）**：
  - [x] 有派工證據（監督模型、工人模型、子會話／視窗 ID、煙霧測試結果）— 見第 3 節。
  - [x] 有獨立評分（評分者非執行工人，且為不同模型／不同會話）— 工廠監督者 `particle-1:free` 獨立評分；見第 3、4 節。
  - [x] 有手機可開連結（可在手機實際打開的預覽連結/位址；非僅本機檔案路徑）— `https://shen-yang-tw.github.io/orange-cat-stars-catcher/` 與區網 `http://192.168.72.119:8765/`，皆 HTTP 200 且 Chrome 觸控實測。
  - [x] 已先開啟電腦網頁伺服器，報告已提示「伺服器已開啟」與連線網址（手機才能連）— PID 3122128，`0.0.0.0:8765`，`README-DELIVERY.md` 明示「伺服器已開啟」與 `http://192.168.72.119:8765/`。
  - [x] 所有交付連結已實測可開（桌機與手機），並附證據 — `evidence/deploy-http.txt`、`evidence/deployed-check.json`、`evidence/server-delivery.log`、`evidence/gates-run-all.log`。
  - [x] 桌機版與手機畫面無裁切/溢出/遮擋（有瑕疵已扣分並修正）— E2E 108/108 版面檢查全 PASS；截圖 390×844 與 1440×900；曾修正開始卡遮到貓耳與音效鈕位置，最終版無遮擋。
  - [x] 已部署 GitHub Pages 上線並提供實測可開部署連結（沒部署連結不算完成；更新後推 GitHub 自動更新網站）— run `52529385188` verify→deploy 成功、Pages HTTP 200；push main 自動更新、PR 只驗證；`evidence/ci-run.json`。
  - [x] 程式檢查/測試/建置/部署檢查全數通過（沒過自動退回）— lint 32/32、測試 44/44、覆蓋率 100%／89.36%、弱掃 49/49、build 預算通過、E2E 108/108、CI success；工廠檢查全 PASS（`evidence/gates-*.log`）。
  - [x] 交付報告已列工廠監督者、專案監督者、工人、完整評分結果、部署連結 — 見 `README-DELIVERY.md` 第 2–5 節。
  - [x] 若發生額度用完/低額度預警，已自動開備援視窗/新會話接續並留紀錄（沒接續不算完成）— Gemini 0%／flint 429／nemotron、flint 逾時後自動切換 `particle-1:free` 與 `iceman-free`，完成審查；紀錄於 `factory/supervisor-registry.md` 與本檔第 3 節。

## 5. 各階段額度用量與預設值紀錄
- 檢查與任命用量：免費模型煙霧／測試約 20 次（多數 429 或大型審查逾時）；`agy` Gemini 成功回覆 `SMOKE_OK 6*7=42` 後 `agy usage` 顯示每週 0%、後續 `RESOURCE_EXHAUSTED`；`iceman-free` 成功 3 次（cost 0）；`particle-1:free` 規格審查 4 次＋最終三閘門 1 次（皆 cost 0）；`openrouter/recursive/flint-v1.1:free`、`openrouter/nvidia/nemotron-3.5-lightning:free` 短煙霧成功（cost 0）但大型審查逾時；`opencode/deepseek-v4.1-flash-free` 成功 2 次（工具回報名目 cost 0.0018、0.00016）。
- 執行與驗收用量：主會話 `openrouter/deepseek/deepseek-v4.1-flash-1214` 費用與 tokens **未查到**（由 Orca 管理，主會話工具未提供計費）；執行時間約 21:02–21:24（22 分鐘），含實作、測試、修正背景快取、截圖與部署。
- 交付用量：GitHub Actions run `52529385188`（Verify＋Deploy 成功）＋後續文件更新 run；GitHub Pages 免費方案；無付費服務。本機靜態伺服器為 Python 內建 `http.server`，無外部費用。
- 已套用的預設值與理由（事後列於一頁報告）：見 `README-DELIVERY.md` 第 6 節與 `PROJECT-BRIEF.md`。

## 6. 備份快照、預覽與下一步
- 動手前基準備份：`.backups/orange-cat-stars-catch-20261229/baseline-factory-and-github.tar.gz`（含 `factory/`、`.github/`、`AGENTS.md`，2026-12-29 20:34 建立）。
- 最新 Git Commit ／ GitHub 推送狀態：專案 repo `shen-yang-tw/orange-cat-stars-catcher`（public，main）；初始功能提交 `cc33c70` 已推送並成功部署；交付文件／證據更新提交見 `git log -1`（已推送，push 即觸發 Actions 自動重新驗證與更新 Pages）。`factory/supervisor-registry.md` 與根目錄 `.github/workflows/orange-cat-stars-catcher-pages.yml` 位於工作區，不屬於專案 repo（工作區非 Git 倉庫）；其基準備份在 `.backups/`。
- 已鎖死不可改動項目：其他既有 `projects/` 資料夾一律不讀不寫；T1 隱私等級；不引入外部 CDN／追蹤器／付費服務；不寫入密鑰或個資；正式版除 `?debug=1` 唯讀診斷外不放入任何除錯後門。
- 回復／回滾方式（rollback）：工廠檔可用 `tar -xzf .backups/orange-cat-stars-catch-20261229/baseline-factory-and-github.tar.gz factory/supervisor-registry.md` 回復；專案程式以 Git commit 為回復點：`git revert <bad-commit> && git push origin main`（自動重新驗證部署），或重跑前一成功 commit 的 workflow；CI `deploy` 以 `needs: verify` 綁定，verify 失敗不部署。回滾流程已定義但未做真實演練（工廠監督者交付閘門扣 1 分，已揭露）。
- 預覽連結／檔案與手機截圖路徑（公開連結須註記「知道連結的人都能看」）：
  - GitHub Pages：<https://shen-yang-tw.github.io/orange-cat-stars-catcher/>（**知道這個連結的人都能看，請勿放置機密或個人資料**；HTTP 200、部署後 Chrome 實測 8/8）。
  - 本機區網（**伺服器已開啟**，PID 3122128，`0.0.0.0:8765`）：<http://192.168.72.119:8765/>／<http://127.0.0.1:8765/>；停止：`kill $(cat evidence/server.pid)`。
  - 截圖：`screenshots/mobile-390x844-{start,play,pause,gameover}.png`、`screenshots/desktop-1440x900-{start,play,pause}.png`、`screenshots/deployed-*`；尺寸、大小、時間、SHA-256 前 16 碼見 `README-DELIVERY.md` 第 5 節。
  - 一頁報告：`README-DELIVERY.md`；證據索引：`evidence/`。
- **下一輪開工的第一個具體動作**：若要續作，先讀本檔與 `README-DELIVERY.md`，再從工廠監督者 `must_fix` 建議挑一項（例如在 `.github/workflows/pages.yml` 的 deploy 後加 HTTP 200／title 部署後 smoke、將 `?debug=1` 除錯分支改由 build flag 於正式建置移除、或做一次真實回滾演練）開新分支實作並重跑 `npm run ci`。
- 是否卡在高風險／花錢／公開上線／個資決定需詢問使用者：否（Auto 模式；T1 無個資、無花費；公開部署依 `DELIVERY.md` 硬閘門執行並已於報告提醒公開連結）。

### 已知風險與限制（工廠監督者已核可，無 hard gate 缺漏）
- **CSP 平台限制**：GitHub Pages 無法設定 HTTP 標頭，CSP 以 `<meta>` 實作；`frame-ancestors`／`report-uri` 無效且未放入，以零 iframe／object／embed／form／外部連結／第三方嵌入、無登入與金流、無敏感操作補償，並記錄於此。
- **除錯介面**：`window.__catGame` 僅在 `?debug=1` 時建立；正式頁已實測 `undefined` 且可正常開始／暫停；屬條件式分支，未於 build 移除（工廠監督者驗收扣 1 分）。
- **測試與效能範圍**：Firefox／Safari 未跨瀏覽器實測；效能僅量測 Chrome 159 headless Linux（行動 390×844 DPR2、桌機 1440×900 DPR1，avg≈60.1fps），未含低階實機 GPU；無 PWA service worker 離線；非 zh 語系安全回退繁中。
- **美術驗收**：無固定測試圖／美術檢查員，視覺以客觀 DOM／尺寸、對比腳本、7 張本機截圖＋4 張部署後截圖與監督者唯讀審查佐證。
- **未覆蓋分支**：15 條防禦性 fallback 分支未覆蓋（行覆蓋 100%、分支 89.36%）；清單與行號在 `evidence/coverage-uncovered-branches.json`。
- **部署後自動 smoke 與回滾演練**：部署後驗證以 Chrome 實跑 8/8 留存（未整合成 Actions 自動 job）；回滾僅定義流程未實戰演練。
- **備援工人**：`opencode/deepseek-v4.1-flash-free` 僅 SMOKE_OK 樣本，未附完整交付樣本。
- **本機伺服器常駐**：為手機區網預覽刻意保持運行（PID 3122128，`0.0.0.0:8765`）；非長期服務，交付後可以 `kill $(cat evidence/server.pid)` 關閉。
- **監控／告警**：靜態頁面以全域錯誤攔截顯示白話提示並暫停（不外傳）；CI 測試／弱掃／E2E 失敗即阻擋部署並在 GitHub Actions 留下紀錄；無外部追蹤或個資告警需求。
