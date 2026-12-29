# TDD — 橘貓接星星（測試、驗收與弱掃計畫）

> 依據 `SDD.md` v1.3（正文＋附錄 A/B/C）與 `factory/SCORING.md` L2 門檻（93 分）撰寫。
> 原則：先定驗收、再實作；所有證據皆可重跑，禁止手動修改證據或跳過失敗。

## 1. 測試範圍與環境
- 執行環境：Linux、Node.js v24.22.1（內建 `node:test`，零外部套件）、Google Chrome 159.0.8154.112（headless CDP）、Python 3（僅工廠檢查腳本與截圖尺寸讀取）。
- 本機測試伺服器：`python3 -m http.server 8765 --bind 0.0.0.0 --directory dist`（交付時保持開啟）。
- 測試對象：`dist/` 建置產物（由 `scripts/build.mjs` 從專案根目錄複製，不引入任何第三方程式碼）。
- 可重跑指令：
  - `npm test`：Node 單元與靜態測試（engine、storage、i18n、a11y 對比／CSP）。
  - `npm run test:coverage`：Node 測試＋覆蓋率（engine.js 行 ≥90%、分支 ≥85% 才通過）。
  - `npm run lint`：`node --check` 全數 JS 檔＋CSS 基本括號／外部資源檢查＋HTML 靜態檢查。
  - `npm run scan`：零相依安全掃描（密鑰、SAST、外部資源、內聯、CSP、SCA），任一 HIGH 即失敗。
  - `npm run build`：建置 `dist/` 並檢查 `index.html ≤ 40KB`、`dist` 總量 ≤ 250KB。
  - `npm run e2e`：Chrome CDP 實跑（390×844 觸控、1440×900 滑鼠＋鍵盤），量 44px、焦點陷阱、inert、live region、效能、網路請求、截圖與完整遊玩流程。
  - `npm run ci`＝`lint` → `test:coverage` → `scan` → `build` → `e2e`（CI 的 verify job 依序執行，任一失敗不得部署）。

## 2. 驗收案例對照（SDD 附錄 A/B/C）
| 編號 | 類別 | 輸入／操作 | 預期結果 | 自動化位置 |
| --- | --- | --- | --- | --- |
| T01 | 計分 | 普通星連擊 1、2、3、4 顆 | +10、+10、+10、+20（combo 4 → ×2） | `tests/engine.test.mjs` |
| T02 | 計分 | 連擊 8、12、16、20 顆 | 倍率 ×3、×4、×5、×5（最高 ×5） | 同上 |
| T03 | 計分 | 連擊 3 時接住彩虹星 | combo=4、+100、caughtTotal+1、maxCombo=4、事件 `catch rainbow` | 同上 |
| T04 | 計分 | 連擊中漏接彩虹星／愛心、烏雲通過 | combo、maxCombo、生命、分數均不變 | 同上 |
| T05 | 生命 | 缺命時接住愛心 | 生命 +1、不加分、不動 combo/maxCombo、事件 `catch heart` | 同上 |
| T06 | 生命 | 滿命（測試注入）接住愛心 | 僅 resolved，不加分、不改生命/combo、不產生事件 | 同上 |
| T07 | 生命 | 漏接普通星、撞到烏雲 | 各扣 1 命、combo=0、事件 `miss`／`cloudHit` | 同上 |
| T08 | 結算 | 第 3 次扣命 | 進入 `ending` 0.55 秒；期間不生成、不碰撞、不計分、不扣命；計時到才 `over` 並發 `gameover` | 同上 |
| T09 | 碰撞 | `y=catchY-10`、`catchY+26` 且 x 對齊 | 命中 | 同上 |
| T10 | 碰撞 | `y=catchY-26.01` 以上／`catchY+26.01` 以下 | 上方不處理、不扣命；下方普通星判漏接 | 同上 |
| T11 | 碰撞 | 最大速度（430×s，s=1.15）＋dt=0.05 連續更新 | 至少一幀位於命中帶並只結算一次 | 同上 |
| T12 | 碰撞 | 同一物件多幀停留命中帶 | 僅第一次結算，不重複加分／扣命 | 同上 |
| T13 | 排序 | 同幀多物件（y 大→小、id 小→大） | 先處理最靠近底部者；生命歸零即停止後續結算 | 同上 |
| T14 | 生成 | elapsed<4 秒；elapsed≥4；彩虹／烏雲／愛心機率 | 4 秒內無烏雲；彩虹 0.06；烏雲 `min(0.20,0.13+0.01*(level-1))`；愛心僅 life<3 且距上次 ≥18 秒為 0.025 | 同上 |
| T15 | 生成 | 同時未結算物件 14 個 | 不再生成；降至 13 個後可補 1 個 | 同上 |
| T16 | 難度 | level 1～8 間隔與速度 | 間隔下限 0.36；速度上限 430；level=8 飽和不再上升 | 同上 |
| T17 | 升級 | 第 12 顆星接住 | caughtTotal=12、level=2、事件 `levelUp{level:2}`；第 84 顆後維持 8 級 | 同上 |
| T18 | 暫停 | 暫停中呼叫 `updateGame` | `elapsed`、`spawnTimer`、`catX`、`endingTimer`、items 全不變、events 空 | 同上 |
| T19 | 時間 | `dt=5` 秒／負值／NaN | 夾為 0.05／0，不暴衝 | 同上 |
| T20 | 亂數 | 固定 seed=20261229 開兩局 | 生成序列（類型、x、vy）完全相同；不同 seed 不同 | 同上 |
| T21 | 事件 | 接住後下一幀、paused、over | 前一幀事件不再重播；`startGame`／`returnToReady` 清空事件 | 同上 |
| T22 | 降級 | 連續 2 個 1 秒窗口 <50fps；再連續 3 秒 ≥58fps | `particleScale` 1 → 0.35 → 1；中間 50–58fps 不觸發 | 同上 |
| T23 | 儲存 | `'abc'`、`'-5'`、`'9999999'`、`'12.9'`、`null`、getItem/setItem 丟例外 | 回 0／0／999999／12／0；例外時轉記憶體 fallback 不崩潰 | `tests/storage.test.mjs` |
| T24 | 語系 | 缺鍵、未知語系、插值 | 回退 zh-TW；再無回鍵名不丟錯；插值純文字不解析 HTML | `tests/i18n.test.mjs` |
| T25 | 對比 | CSS 色票 pair（一般文字／大字／UI／焦點） | 一般文字 ≥4.5:1；大字與 UI ≥3:1 | `tests/a11y.test.mjs` |
| T26 | 版面 | 390×844 與 1440×900 | 無水平溢出、卡片完整可見、HUD／按鈕不裁切遮擋 | `scripts/e2e.mjs` |
| T27 | 觸控 | 手機 390×844 以 CDP Touch 拖曳 | 接住至少 1 顆星、分數增加、HUD 同步 | 同上 |
| T28 | 流程 | 開始→暫停→繼續→生命歸零→結算→再玩一次→回首頁 | 狀態、焦點、overlay、最高分持久化皆正確 | 同上 |
| T29 | 無障礙 | overlay 開啟 Tab／Shift+Tab、inert、live region、44px、focus-visible | 焦點不逃出 modal；背景 inert；播報更新；所有可見按鈕 ≥44×44；focus 樣式存在 | 同上 |
| T30 | 音效 | 首次互動前後、靜音切換 | 首次互動前 contexts=0；互動後 1；重開不新增 AudioContext；靜音圖示/aria 同步 | 同上 |
| T31 | 網路 | CDP Network 攔截全部請求 | 零外部網域、零混合內容、零 console error、零 HTTP≥400 | 同上 |
| T32 | 效能 | 連續 5 秒 rAF 取樣＋資源大小 | 記錄 avg FPS、p95 frame time、worst frame；軟性門檻 avg≥45、worst≤250ms；index≤40KB、dist≤250KB | 同上＋`scripts/build.mjs` |
| T33 | 生命週期 | 再玩一次／回首頁後檢查 debug | `rafGeneration=1`、`listenersRegistered=1`、`audioContexts≤1`、`particles=0` | 同上 |
| T34 | 安全 | `npm run scan`：密鑰／SAST／外部資源／內聯／CSP／SCA | 0 HIGH；runtime 相依 0 | `scripts/security-scan.mjs` |
| T35 | 零技術 30 秒 | 依 SDD B.8 清單實跑 | 6 步驟皆可完成、無工程術語 | `evidence/e2e-report.json`＋截圖 |

## 3. 靜態安全與弱掃規則（M5）
- 密鑰掃描：AKIA、私鑰 PEM、api key/password 賦值、ghp_、sk- 等樣式；命中即 HIGH。
- SAST（自製零相依規則）：禁止 `eval(`、`new Function(`、`document.write(`、`.innerHTML =`、`insertAdjacentHTML`、`outerHTML =`；僅 `src/storage.js` 可透過安全包裝存取 `localStorage`。
- 外部資源／內聯：HTML 不得有外部 `src`/`href`、`<iframe>`、`<object>`、`<embed>`、`<form action>`、無 `src` 的 `<script>`、`on*=` 屬性、`style=` 屬性；CSS 不得有 `@import` 或外部 `url(http...)`；JS 不得有外部 `http(s)` 資源。
- CSP：`index.html` 必須含完整 meta CSP（見 SDD C.9 與 HANDOVER 已知限制：meta 的 `frame-ancestors` 無效，以零嵌入／零外連補償）。
- SCA：`package.json` 無 runtime 相依，`dist/` 無 `node_modules`、無未預期檔案。
- DAST：靜態伺服器 HTTP 200、CSP meta、查詢字串不寫入 DOM、CDP 網路全同源、零混合內容、零 console error。
- 高風險未修不得部署；例外僅能由工廠監督者書面核准並記錄在 `HANDOVER-STATE.md`（本專案目前無例外）。

## 4. 視覺與雙端截圖驗收
- 必拍：`screenshots/mobile-390x844-start.png`、`mobile-390x844-play.png`、`mobile-390x844-gameover.png`、`desktop-1440x900-start.png`、`desktop-1440x900-play.png`、`desktop-1440x900-pause.png`（可再加部署後截圖）。
- 驗收：標題、主要按鈕、HUD、貓咪、籃子、掉落物完整可見；無水平滾動、無文字重疊、卡片不出界；對比率符合 A11Y-1；Canvas 浮字使用深色背板確保對比。
- 零技術 30 秒：開連結→看到標題與「開始接星星」→點開始→拖曳接到至少 1 顆星且分數增加→暫停再繼續→生命用完看到結算→按「再玩一次」分數歸零；全部步驟不須看說明或終端機。

## 5. 證據清單（存於 `evidence/`）
- `preflight-registry.log`、`supervisor-selection.log`、`spec-gate-check.log`、`entry-gate-spec.log`、`spec-gate-result.json`
- `lint.log`、`test.log`、`coverage.log`、`security-scan.json`、`build.log`、`e2e-report.json`、`dast-network.json`、`performance.json`
- `screenshots/` 截圖、`gates-*.log`、`deploy-*.log`、`pages-*.log`
- 最終 `README-DELIVERY.md` 一頁報告與 `HANDOVER-STATE.md` 總帳。

## 6. 風險與限制
- GitHub Pages 無法設定 HTTP 回應標頭：CSP 以 meta 實作，`frame-ancestors`／`report-uri` 在 meta 無效，以零 iframe／零表單外送／零外部連結與第三方嵌入作為補償，並在 HANDOVER 記錄已知風險。
- 無頭 Chrome 的 FPS 會受機器負載影響：效能門檻為軟性 gating（avg≥45、worst≤250ms，未達自動重試 1 次），真機以 60fps 為目標；效能證據以連續 5 秒 rAF 樣本與 p95／worst 記錄。
- 本專案沒有美術檢查員固定測試圖，視覺審查以客觀 DOM/截圖檢查、對比腳本與工廠監督者獨立審查補足；已於 registry 與 HANDOVER 誠實註記。
