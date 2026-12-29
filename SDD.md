# SDD.md — 橘貓接星星 軟體設計文件

## 1. 文件資訊與風險分級

| 欄位 | 內容 |
|---|---|
| 文件名稱 | SDD.md（Software Design Document） |
| 專案名稱 | 橘貓接星星（Orange Cat Catching Stars） |
| 文件版本 | v1.3（含附錄 A、B、C 補強） |
| 撰寫日期 | 2026-12-29 |
| 文件狀態 | 草案（待實作與驗收） |
| 專案類型 | 手機網頁小遊戲（Mobile-first Web Game） |
| 發佈等級 | T1 公開（Public） |
| 授權/成本策略 | 免費優先、無付費依賴、無後端費用 |
| 技術基線 | 原生 HTML / CSS / Canvas 2D / Web Audio / ES Modules |
| 測試與部署 | Node 測試、GitHub Actions 部署 GitHub Pages |
| 目標平台 | 手機瀏覽器優先，桌機瀏覽器相容 |

### 1.1 風險分級（T1 公開）

| 風險面向 | 等級 | 說明 | 控制措施 |
|---|---|---|---|
| 個資/隱私 | 低 | 不蒐集個資、不建立帳號、不傳送遊戲資料到伺服器 | 僅使用 localStorage 儲存最高分與靜音設定；無追蹤器 |
| 資安供應鏈 | 低中 | 公開靜態頁面仍可能被植入惡意第三方資源 | 禁止外部套件/CDN/後端；嚴格 CSP；CI 檢查外部資源 |
| 可用性/體驗 | 中 | 手機效能差會造成掉幀、誤觸、畫面溢出 | 60fps 目標、粒子降級、固定場地上限、雙尺寸驗收 |
| 內容安全 | 低 | 無使用者上傳內容、無聊天室 | 不使用 `innerHTML` 插入外部資料；僅使用文字節點/固定模板 |
| 維運風險 | 低 | 靜態部署、無資料庫 | GitHub Pages 部署、HTTP 200 健康檢查、可回滾版本 |

**風險結論**：本專案為 T1 公開靜態遊戲，主要風險集中在前端效能、瀏覽器相容性與供應鏈污染。設計以「零外部依賴、可測試純邏輯、嚴格 CSP、固定資源預算」作為核心控制。

## 2. 需求目標

### 2.1 產品目標

1. 提供一款可在手機瀏覽器立即遊玩的休閒小遊戲，玩家操作橘貓接住星星、避開烏雲。
2. 以原創繪本風視覺建立辨識度，無需下載、無需註冊、開啟即玩。
3. 在低成本、零後端、零外部依賴條件下，兼顧可維護性、可測試性與可部署性。

### 2.2 使用者目標

| 使用者 | 目標 | 成功標準 |
|---|---|---|
| 手機玩家 | 單手拖曳即可遊玩 | 390×844 畫面不裁切、不溢出，按鈕可點擊，操作延遲可接受 |
| 桌機玩家 | 用滑鼠或鍵盤遊玩 | 1440×900 正常顯示，滑鼠拖曳與 ←→/AD 皆可控制 |
| 回訪玩家 | 挑戰更高分 | 最高分正確保存並在首頁/結算顯示 |
| 無障礙使用者 | 可理解與操作 | 鍵盤可操作、焦點可見、文字對比足夠、狀態有文字提示 |

### 2.3 非目標（Out of Scope）

- 不提供多人連線、排行榜伺服器、帳號系統。
- 不提供外部圖片/音訊素材下載、CDN、第三方字型。
- 不提供付費道具、廣告、追蹤分析。
- 不支援離線安裝 PWA（本版不強制，可作未來擴充）。

### 2.4 成功指標（可驗收）

- 首次可互動時間（本機/Pages 快取後情境）< 1.5 秒（見第 8 章量測條件）。
- `index.html` 傳輸/檔案大小 ≤ 40 KB；整體發佈資源總量 ≤ 250 KB。
- 手機 390×844 與桌機 1440×900 截圖無裁切、無水平捲軸溢出。
- 核心規則單元測試覆蓋計分、碰撞、生命、倍率、暫停重置，全部通過。
- GitHub Pages 部署後首頁 HTTP 200。

## 3. 功能規格

### 3.1 遊戲核心規則

| 欄位 | 規格 | 驗收條件 |
|---|---|---|
| 場地 | 直式夜空場地，寬度上限 720px，置中顯示 | 桌機寬 1440 時場地寬不超過 720px；手機寬 390 時自適應不溢出 |
| 玩家角色 | 下方提籃橘貓，可左右移動 | 角色不移出場地邊界 |
| 操作 | 手指拖曳、滑鼠拖曳/按住移動、鍵盤 ←→ / A D | 三種輸入皆可移動；觸控時頁面不跟著捲動 |
| 掉落物 | 普通星、彩虹星、愛心、烏雲 | 四種類型皆可生成並可見 |
| 生命 | 初始 3，最大 3（顯示上限 3） | 開始新局生命固定為 3 |
| 計分 | 普通星 +10；彩虹星 +50；愛心滿命時 +20 | 分數即時更新且累加正確 |
| 連擊 | 接住普通星或彩虹星累積連擊；彩虹星「不斷連擊」 | 接彩虹星後連擊不歸零；漏接普通星或碰烏雲才依規則重置 |
| 倍率 | 每 4 顆連擊升 1 倍，最高 ×5 | 連擊 0-3=×1，4-7=×2，8-11=×3，12-15=×4，16+=×5 |
| 夜晚等級 | 每接住 12 顆（可計分星星）升 1 級，最多 8 級 | 等級 1~8；達 8 級後不再增加 |
| 扣命 | 碰到烏雲扣 1 命；漏接普通星扣 1 命 | 兩種事件各扣 1 命；生命 0 進入結算 |
| 補命 | 愛心補 1 命；滿命時不補命改 +20 分 | 生命 3 時吃愛心，生命仍為 3、分數 +20 |
| 暫停 | 按 P / Esc 切換暫停；切換瀏覽器分頁自動暫停 | 暫停時掉落物停止、計時停止、輸入不累計分數 |
| 結算 | 生命歸零顯示結算面板 | 顯示本局分數、最高分、再玩一次、回首頁 |
| 紀錄 | 最高分與靜音設定存 localStorage | 重新整理後仍保留；無個資欄位 |

### 3.2 掉落物規則明細

| 類型 | 效果 | 連擊 | 生命 | 分數 | 生成權重（預設） | 備註 |
|---|---:|---|---:|---:|---:|---|
| 普通星 | 接住得分 | +1 | 不變 | +10 × 倍率 | 62% | 漏接扣 1 命並重置連擊 |
| 彩虹星 | 高分獎勵 | +1 且不斷連擊 | 不變 | +50 × 倍率 | 12% | 「不斷連擊」定義：接住彩虹星不會因任何連擊衰減規則中斷；僅漏接普通星或碰烏雲會重置 |
| 愛心 | 補命 | 不變 | +1（上限 3） | 滿命時 +20 | 10% | 未滿命時不加分 |
| 烏雲 | 障礙 | 重置為 0 | -1 | 0 | 16% | 漏接烏雲不扣命 |

### 3.3 分數與倍率計算

- 基礎得分：普通星 10、彩虹星 50。
- 實際得分：`floor(基礎得分 × 目前倍率)`。
- 倍率由連擊決定：

```text
倍率 = min(5, 1 + floor(連擊數 / 4))
```

| 連擊數 | 倍率 |
|---:|---:|
| 0–3 | ×1 |
| 4–7 | ×2 |
| 8–11 | ×3 |
| 12–15 | ×4 |
| 16 以上 | ×5 |

**驗收範例**：
- 連擊 3 時接普通星：+10。
- 連擊 4 時接普通星：+20。
- 連擊 16 時接彩虹星：+250。
- 生命滿時接愛心：+20，連擊不變。

### 3.4 關卡節奏與難度

- 遊戲為無限生存制，無固定關卡結束，依生命歸零結算。
- 夜晚等級影響背景氛圍與掉落速度，不改變基本得分規則。
- 難度曲線平滑：每提升夜晚等級，掉落速度增加 6%，生成間隔縮短 4%，上限受預設值限制。
- 夜晚等級計算：`level = min(8, 1 + floor(已接住可計分星星數 / 12))`。

## 4. 狀態機

### 4.1 狀態清單

| 狀態 | 說明 | 進入條件 | 離開條件 |
|---|---|---|---|
| `BOOT` | 載入資源、初始化模組 | 頁面載入 | 初始化完成進入 `HOME` |
| `HOME` | 首頁/開始畫面 | 初始化完成或結算返回 | 按開始進入 `PLAYING` |
| `PLAYING` | 遊戲進行中 | 開始或再玩一次 | 按暫停/切分頁進入 `PAUSED`；生命歸零進入 `GAME_OVER` |
| `PAUSED` | 暫停中 | 遊戲中按 P/Esc 或分頁隱藏 | 按繼續回 `PLAYING`；按回首頁回 `HOME` |
| `GAME_OVER` | 結算畫面 | 生命歸零 | 再玩一次進入 `PLAYING`；回首頁進入 `HOME` |

### 4.2 狀態轉移表

| 目前狀態 | 事件 | 下一狀態 | 動作 |
|---|---|---|---|
| BOOT | `init_success` | HOME | 顯示首頁、讀取 localStorage、繪製首幀 |
| HOME | `start_click` | PLAYING | 重置局內資料、開始計時/生成 |
| PLAYING | `pause_toggle` | PAUSED | 停止更新、顯示暫停面板 |
| PLAYING | `visibility_hidden` | PAUSED | 自動暫停、記錄暫停來源為系統 |
| PLAYING | `life_zero` | GAME_OVER | 停止生成、寫入最高分、顯示結算 |
| PAUSED | `resume_click` / `pause_toggle` | PLAYING | 恢復更新（不補償遺失掉落） |
| PAUSED | `home_click` | HOME | 清理局內物件、保留最高分/靜音 |
| GAME_OVER | `retry_click` | PLAYING | 完整重置局內資料並開始 |
| GAME_OVER | `home_click` | HOME | 回首頁顯示最高分 |

### 4.3 暫停與重置規則

- 暫停時必須停止：物件位移、生成計時器、動畫邏輯時間累加、連擊/分數變化。
- 暫停時允許：切換靜音、查看說明、按鈕焦點移動。
- `visibilitychange` 為 `hidden` 時，若目前為 `PLAYING`，必須自動轉為 `PAUSED`。
- 恢復時不得把暫停期間的時間差一次性補回，避免物件瞬移。
- `retry_click` 與 `start_click` 都必須呼叫同一個重置流程，確保沒有殘留狀態。

**重置清單（必須全部歸零/還原）**：
- 分數=0、生命=3、連擊=0、倍率=1、夜晚等級=1。
- 已接住可計分星星數=0。
- 掉落物陣列清空、粒子清空。
- 生成計時器、速度倍率、角色位置回預設。
- 暫停旗標=false、結算旗標=false。

## 5. 模組架構與介面

### 5.1 模組總覽

| 模組 | 檔案 | 職責 | 依賴 |
|---|---|---|---|
| engine | `src/engine.js` | 純邏輯：狀態、計分、碰撞、生命、倍率、生成判定、重置 | 無（純函式/可測） |
| renderer | `src/renderer.js` | Canvas 繪製：背景、角色、掉落物、HUD、粒子 | engine 提供狀態 |
| audio | `src/audio.js` | Web Audio 合成音效與靜音控制 | 瀏覽器 AudioContext |
| storage | `src/storage.js` | localStorage 讀寫與容錯 | 瀏覽器 localStorage |
| i18n | `src/i18n.js` | 文案字典與文字查詢 | 無 |
| main | `src/main.js` | DOM 綁定、輸入、主迴圈、狀態機協調 | 以上模組 |

依賴方向原則：`main` 可呼叫其他模組；其他模組不得反向依賴 `main`；`engine` 不得存取 DOM、Canvas、Audio、localStorage。

### 5.2 目錄建議

```text
.
├─ index.html
├─ styles.css
├─ src/
│  ├─ main.js
│  ├─ engine.js
│  ├─ renderer.js
│  ├─ audio.js
│  ├─ storage.js
│  └─ i18n.js
├─ tests/
│  ├─ engine.score.test.mjs
│  ├─ engine.collision.test.mjs
│  ├─ engine.life.test.mjs
│  ├─ engine.multiplier.test.mjs
│  └─ engine.pause-reset.test.mjs
├─ .github/workflows/deploy.yml
└─ SDD.md
```

### 5.3 關鍵介面（設計契約）

以下為建議介面，實作可微調名稱，但輸入/輸出語意與可測性必須保留。

```js
// engine.js
export function createInitialState(config) => state
export function resetGame(state, config) => nextState
export function startGame(state, nowMs) => nextState
export function togglePause(state, source) => nextState
export function updateGame(state, input, dtMs, nowMs, rng) => nextState
export function movePlayer(state, direction, dtMs, config) => nextState
export function setPlayerX(state, x, config) => nextState
export function spawnEntity(state, rng, config) => nextState
export function resolveCatch(state, entity, config) => nextState
export function resolveMiss(state, entity, config) => nextState
export function checkCollision(a, b) => boolean
export function getMultiplier(combo) => number
export function getNightLevel(caughtStars) => number
```

```js
// renderer.js
export function createRenderer(canvas, ctx) => renderer
export function resizeRenderer(renderer, viewport) => void
export function renderFrame(renderer, state, assets) => void
```

```js
// audio.js
export function createAudio() => audioApi
export function unlockAudio(audioApi) => Promise<void>
export function playSfx(audioApi, name) => void
export function setMuted(audioApi, muted) => void
export function getMuted(audioApi) => boolean
```

```js
// storage.js
export function loadSettings() => { highScore: number, muted: boolean }
export function saveHighScore(score) => void
export function saveMuted(muted) => void
```

```js
// i18n.js
export function t(key, params) => string
export function getLocale() => 'zh-TW'
```

### 5.4 engine 狀態資料結構（建議）

```js
const state = {
  phase: 'HOME', // BOOT|HOME|PLAYING|PAUSED|GAME_OVER
  score: 0,
  highScore: 0,
  lives: 3,
  combo: 0,
  multiplier: 1,
  nightLevel: 1,
  caughtStars: 0,
  muted: false,
  player: { x: 180, y: 640, width: 96, height: 64, speed: 520 },
  entities: [],
  particles: [],
  timers: { spawnMs: 0, elapsedMs: 0 },
  lastResult: { reason: '', finalScore: 0 }
};
```

**設計限制**：
- `engine` 所有函式以資料輸入/輸出為主，避免隱藏全域可變狀態。
- 隨機性由 `rng()` 注入，測試可用固定亂數種子或 stub。
- 碰撞採 AABB（軸對齊矩形）判定，規則簡單可測。

## 6. 視覺音效

### 6.1 視覺方向

- 風格：原創繪本風夜空、柔和顆粒感、暖色角色對比冷色背景。
- 場景：深藍到靛紫漸層夜空、月亮、遠景山丘、少量星點閃爍。
- 角色：暖橘虎斑貓，頭戴/身旁提籃造型，表情友善；以 Canvas 程序化繪製（圓形、橢圓、貝茲曲線、線條）。
- 掉落物：普通星（黃色五角星）、彩虹星（多色星+光暈）、愛心（粉紅）、烏雲（灰紫雲朵）。
- UI：大按鈕、圓角卡片、清楚分數/生命/連擊/倍率顯示。

### 6.2 程序化繪製規範

| 元素 | 繪製方式 | 驗收 |
|---|---|---|
| 背景 | 線性漸層 + 星點陣列 + 月亮圓形 | 無外部圖片檔 |
| 橘貓 | 圓形頭、橢圓身體、三角耳、條紋線條、提籃矩形/弧形 | 可辨識為橘貓與提籃 |
| 星星 | 路徑繪製五角星 | 普通星與彩虹星可區分 |
| 雲朵 | 多個重疊圓/橢圓組合 | 烏雲與背景可區分 |
| 粒子 | 小圓點/星芒，生命週期短 | 高負載時可降級或關閉 |

### 6.3 音效規範（Web Audio 合成）

| 事件 | 音效 | 實作方式 |
|---|---|---|
| 接普通星 | 清脆短音 | Oscillator + Gain envelope |
| 接彩虹星 | 亮麗上行音 | 兩段頻率滑動 |
| 接愛心 | 溫暖提示音 | 正弦波短旋律 |
| 扣命/碰雲 | 低沉失誤音 | 三角波/方波低頻短音 |
| 按鈕 | 輕微點擊音 | 短促 envelope |
| 結算 | 收束音 | 下降音階 |

**音效限制**：
- 不載入外部音訊檔案。
- AudioContext 必須在使用者互動後啟動/解鎖（符合瀏覽器政策）。
- 靜音開關立即生效，並寫入 localStorage。
- 靜音時不得產生可聽見輸出（可暫停/降 gain 至 0）。

## 7. 版面無障礙

### 7.1 版面規範

| 欄位 | 規格 | 驗收 |
|---|---|---|
| 手機基準 | 390×844 | 無裁切、無水平溢出 |
| 桌機基準 | 1440×900 | 無裁切、內容置中 |
| 場地寬上限 | 720px | 大螢幕不過寬 |
| 按鈕尺寸 | 最小 44×44px | 觸控可點擊 |
| 字體 | 系統字體堆疊（Noto Sans TC/系統預設） | 不依賴外部字型 |
| 安全邊距 | 16px 以上 | 內容不貼邊 |

### 7.2 無障礙（A11y）

- 所有互動元素使用原生 `button` 或可聚焦元素，不用 `div` 假按鈕。
- 鍵盤可操作：Tab 可移動焦點、Enter/Space 可觸發按鈕。
- 遊戲控制：←→/AD 移動、P/Esc 暫停。
- 焦點可見：按鈕與可聚焦元素有明顯 focus 樣式。
- 狀態提示：分數、生命、倍率、暫停、結算使用可見文字；關鍵狀態可加 `aria-live="polite"`。
- 對比：文字與背景對比清楚（目標達 WCAG AA 一般文字對比精神，實作時以深淺色檢查）。
- 動態效果：粒子可依效能降級；不使用強烈閃爍。

### 7.3 輸入與觸控

- 觸控拖曳時設定 `touch-action: none` 於遊戲區，避免捲動干擾。
- 滑鼠支援按下拖曳與移動。
- 鍵盤移動採持續速度控制，放開即停止。
- 多重輸入同時存在時，以最後有效輸入為準，不產生角色跳躍。

## 8. 效能

### 8.1 效能預算

| 指標 | 目標 | 量測方式 |
|---|---|---|
| 可互動時間 | < 1.5 秒 | 本機靜態伺服器或 Pages，Chrome DevTools Performance/Lighthouse 觀察可互動 |
| index.html 大小 | ≤ 40 KB | `wc -c index.html` 或 CI 檔案大小檢查 |
| 總量 | ≤ 250 KB | 發佈目錄總檔案大小加總 |
| 幀率 | 60fps 目標 | Chrome Performance 面板觀察遊戲中 10 秒 |
| 掉幀處理 | 自動降粒子 | 當平均 FPS 低於 50（連續 2 秒）降低粒子密度 |

### 8.2 效能策略

- 不使用外部套件、字型、圖片、音訊檔，減少請求數。
- Canvas 只重繪單一場景，不使用多層大型 DOM 動畫。
- 物件池或簡易陣列回收：離場掉落物移除，避免無限成長。
- 粒子上限預設 60；低效能模式降為 20 或關閉。
- `requestAnimationFrame` 驅動主迴圈；暫停時停止更新邏輯。
- 事件監聽使用被動模式（適用時），避免不必要阻塞。

### 8.2 效能策略

- 不使用外部套件、字型、圖片、音訊檔，減少請求數與供應鏈風險。
- Canvas 只重繪單一場景，不使用多層大型 DOM 動畫；HUD 以少量 DOM 文字節點更新，避免每幀重建。
- 物件池或簡易陣列回收：離場掉落物移除，避免無限成長；粒子到期即回收。
- 粒子上限預設 60；低效能模式降為 20 或關閉。當連續 2 秒平均 FPS 低於 50，自動降級；回到 58 FPS 以上且穩定 3 秒後才恢復。
- `requestAnimationFrame` 驅動主迴圈；暫停時停止更新邏輯，只保留必要的靜態畫面繪製或完全不排程重繪。
- 事件監聽使用被動模式（適用時），避免不必要阻塞；觸控拖曳僅在遊戲區啟用，減少全頁手勢干擾。
- 裝置像素比（DPR）上限採 2，避免高 DPR 手機造成過大畫布與 GPU 負擔。
- 生成與碰撞使用簡單規則：AABB 碰撞、固定權重抽樣、線性速度模型；不引入物理引擎。
- 音效節點即用即放：短音效播放後釋放節點，避免長時間累積 AudioNode。

### 8.3 效能驗收方式

| 欄位 | 驗收方法 | 通過標準 |
|---|---|---|
| 可互動時間 | Chrome DevTools Performance/Lighthouse，本機靜態伺服器量測 | 可互動 < 1.5 秒 |
| 檔案大小 | `wc -c index.html`；發佈目錄總大小加總 | `index.html ≤ 40KB`、總量 `≤ 250KB` |
| 幀率 | Chrome Performance 錄製 10 秒實際遊玩 | 平均接近 60fps，無明顯卡死 |
| 降級機制 | 以 DevTools CPU throttling 模擬低效能 | 粒子自動降級，遊戲仍可操作 |
| 記憶體穩定 | 連續遊玩 3 分鐘觀察 Performance monitor | 物件數不持續無限成長 |

## 9. 隱私資安與合規

### 9.1 隱私原則

- 本專案不蒐集、不中繼、不上傳任何個人資料。
- 不建立帳號、不要求姓名、Email、電話、定位、裝置識別碼。
- 不使用 Cookie 追蹤、不使用第三方分析、不中嵌廣告或追蹤像素。
- 僅使用瀏覽器 `localStorage` 儲存必要遊戲設定：
  - `highScore`：最高分（數字）
  - `muted`：靜音設定（布林）
- localStorage 資料僅在使用者本機瀏覽器內使用，不作為網路傳輸內容。

### 9.2 資安控制

| 控制項 | 規格 | 驗收方式 |
|---|---|---|
| CSP | `index.html` 設定嚴格 CSP，預設僅允許同源資源；禁止外部 script/style/font/media/connect | 檢查 meta CSP；DevTools Console 無 CSP 違規 |
| 外部資源 | 禁止 CDN、外部 JS/CSS、外部圖片/音訊/字型 | CI 掃描 HTML/CSS/JS 無 `http://`、`https://` 外部引用（允許註解中的文件說明除外，實作時應避免） |
| DOM 安全 | 不使用 `innerHTML` 插入外部資料；遊戲文字以固定字典與 `textContent` 更新 | 程式碼審查與靜態檢查 |
| 依賴安全 | 無第三方套件、無 lockfile 依賴下載需求 | 專案無 `node_modules` 依賴；CI 不執行外部安裝 |
| 密鑰管理 | 不得包含 API key、token、憑證、私密端點 | SAST/密鑰掃描通過 |
| 輸入處理 | 只接受固定鍵值與指標座標；localStorage 讀取需做型別與範圍驗證 | 單元/手動測試：異常值不造成崩潰 |
| 供應鏈 | GitHub Actions 使用固定版本或可審核版本策略；不下載未審核腳本 | 檢查 workflow YAML |

**建議 CSP（實作時可依同源需求微調）**：

```html
<meta http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'">
```

> 說明：本專案不使用 data 圖片亦可移除 `data:`；若最終未使用，應收斂為更嚴格設定。任何放寬都需在變更紀錄說明原因。

### 9.3 localStorage 容錯與合規

- 讀取時若資料不存在、JSON/格式錯誤、數值超出範圍，回退預設值（`highScore=0`、`muted=false`）。
- 寫入失敗（隱私模式/容量限制）不得中斷遊戲；僅忽略保存並在主控台留下非敏感警告（正式版可靜默）。
- 不儲存時間戳以外的識別資訊；本版不需時間戳。
- 由於無個資蒐集與無追蹤，隱私負擔最低；仍應在頁面可見區提供簡短說明：「本遊戲僅在你的裝置保存最高分與靜音設定」。

## 10. 部署與 CI/CD

### 10.1 部署目標

- 部署平台：GitHub Pages。
- 部署來源：`main` 分支（或指定發佈分支）的靜態檔案。
- 部署結果：公開可存取的 HTTPS 靜態網站，首頁回應 HTTP 200。

### 10.2 GitHub Actions 流程

| 階段 | 工作 | 通過條件 |
|---|---|---|
| Checkout | 取出程式碼 | 成功 |
| Setup Node | 安裝 Node（LTS） | 成功 |
| Unit Test | 執行 Node 測試（`node --test` 或專案腳本） | 全數通過 |
| Static Checks | 檢查外部資源引用、禁止 `innerHTML` 注入外部資料、密鑰/敏感字串掃描 | 無違規 |
| Size Budget | 檢查 `index.html <= 40KB`、總量 `<= 250KB` | 符合預算 |
| Build/Prepare | 整理發佈目錄（若無建置步驟則直接複製靜態檔） | 產物完整 |
| Deploy | 發佈至 GitHub Pages | 部署成功 |
| Post-check | 對 Pages URL 發送請求確認首頁 HTTP 200 | HTTP 200 |

### 10.3 CI/CD 驗收規則

- 任一測試或檢查失敗，必須阻止部署。
- workflow 不得安裝 npm 外部依賴（本專案無依賴）；若未來新增，需先更新 SDD 與資安審查。
- 部署產物只包含必要檔案：`index.html`、`styles.css`、`src/*.js`、必要資產（本版預期無）。
- 禁止將測試檔、設計稿、暫存檔部署為主要入口。

## 11. 測試與驗收標準

### 11.1 單元測試（Node）

`engine` 模組必須可在 Node 環境下以純邏輯測試，不依賴瀏覽器 API。

| 測試編號 | 類別 | 案例 | 預期結果 |
|---|---|---|---|
| UT-01 | 計分 | 連擊 3 接普通星 | 分數 +10，連擊 +1 |
| UT-02 | 計分 | 連擊 4 接普通星 | 分數 +20，倍率 ×2 |
| UT-03 | 計分 | 接彩虹星 | 分數 +50×倍率，連擊 +1 |
| UT-04 | 連擊 | 接彩虹星後再接普通星 | 連擊不中斷，正常累加 |
| UT-05 | 生命 | 漏接普通星 | 生命 -1，連擊歸零 |
| UT-06 | 生命 | 碰到烏雲 | 生命 -1，連擊歸零 |
| UT-07 | 生命 | 愛心補命 | 生命 +1，最高不超過 3 |
| UT-08 | 滿命愛心 | 生命 3 時接愛心 | 生命維持 3，分數 +20 |
| UT-09 | 倍率 | 連擊 0/4/8/12/16 | 倍率 1/2/3/4/5 |
| UT-10 | 夜晚等級 | 接住 0/12/24/84 顆可計分星星 | 等級 1/2/3/8，超過不再增加 |
| UT-11 | 碰撞 | AABB 重疊與不重疊 | 正確回傳 true/false |
| UT-12 | 暫停 | 暫停期間 update | 物件位置、分數、計時不變 |
| UT-13 | 重置 | retry/start 重置 | 分數/生命/連擊/倍率/等級/物件陣列回初始值 |
| UT-14 | 結算 | 生命歸零 | phase 轉為 GAME_OVER，最高分更新 |

### 11.2 安全與靜態檢查

| 檢查編號 | 檢查欄位 | 通過標準 |
|---|---|---|
| ST-01 | 外部資源掃描 | 程式與 HTML/CSS 無 CDN、無外部 http(s) 資源依賴 |
| ST-02 | 密鑰掃描 | 無 token、API key、私鑰、密碼字串 |
| ST-03 | DOM 安全 | 無 `innerHTML` 插入外部資料；無 `eval`/不必要動態執行 |
| ST-04 | CSP | 存在嚴格 CSP，瀏覽器無違規 |
| ST-05 | 追蹤器 | 無 GA、Pixel、第三方追蹤腳本 |

### 11.3 手動驗收與實際遊玩流程

必須在 Chrome 執行雙尺寸截圖與實際遊玩流程：

**尺寸 A：手機 390×844**
1. 開啟首頁，確認無水平捲軸、標題與按鈕完整可見。
2. 點「開始遊戲」，拖曳橘貓接住普通星，確認分數增加。
3. 接住彩虹星，確認分數大幅增加且連擊不中斷。
4. 碰到烏雲或漏接普通星，確認生命扣 1、連擊重置。
5. 按暫停/切分頁，確認遊戲停止；恢復後可繼續。
6. 故意耗盡生命，確認結算畫面顯示本局分數、最高分、再玩一次、回首頁。
7. 重新整理頁面，確認最高分與靜音設定保留。

**尺寸 B：桌機 1440×900**
1. 確認場地置中、寬度不超過 720px。
2. 使用滑鼠與鍵盤 ←→/AD 操作皆正常。
3. Tab 可移動焦點，Enter/Space 可觸發按鈕。
4. 同樣完成一局實際遊玩並進入結算。

**截圖要求**：
- 至少包含：首頁、遊玩中、暫停、結算（手機 390×844）。
- 至少包含：首頁或遊玩中（桌機 1440×900）。
- 截圖需可看出無裁切、無溢出、主要 HUD 可讀。

### 11.4 發佈驗收

| 驗收項 | 標準 |
|---|---|
| Pages 可用性 | 首頁 HTTP 200 |
| 遊戲可玩 | 新訪客可從首頁開始並完成一局 |
| 紀錄保存 | 最高分/靜音在重新整理後保留 |
| 無外部依賴 | Network 面板無第三方資源請求 |
| 效能預算 | index ≤ 40KB、總量 ≤ 250KB |

## 12. 預設值與限制

| 類別 | 欄位 | 預設值 | 限制/說明 |
|---|---|---:|---|
| 遊戲 | 初始生命 | 3 | 最大 3 |
| 遊戲 | 普通星分數 | +10 | 受倍率影響 |
| 遊戲 | 彩虹星分數 | +50 | 受倍率影響，不斷連擊 |
| 遊戲 | 滿命愛心分數 | +20 | 僅滿命時給分 |
| 遊戲 | 倍率 | ×1 起始 | 每 4 連擊升級，最高 ×5 |
| 遊戲 | 夜晚等級 | 1 起始 | 每 12 顆可計分星星升級，最高 8 |
| 生成 | 生成間隔 | 850 ms | 隨等級縮短，最低 520 ms |
| 生成 | 掉落速度 | 180 px/s | 隨等級增加，最高 320 px/s |
| 生成 | 權重 | 普通星 62%、彩虹星 12%、愛心 10%、烏雲 16% | 合計 100% |
| 版面 | 場地寬上限 | 720 px | 超過時置中 |
| 版面 | 按鈕最小尺寸 | 44×44 px | 不可小於可觸控標準 |
| 效能 | DPR 上限 | 2 | 避免高解析畫布過載 |
| 效能 | 粒子上限 | 60 | 降級後 20 或 0 |
| 效能 | index.html | ≤ 40 KB | CI 阻擋超標 |
| 效能 | 總量 | ≤ 250 KB | CI 阻擋超標 |
| 儲存 | localStorage key | `orange-cat-catching-stars:v1` | 僅存最高分與靜音 |
| 安全 | 外部資源 | 0 | 禁止 CDN/第三方資源 |
| 安全 | 追蹤器 | 0 | 禁止分析與追蹤 |

**限制說明**：
- 所有規則以本文件為準；若實作需調整預設值，必須同步更新測試與變更紀錄。
- 不得為了視覺效果引入外部素材而突破資源預算。
- 不得因方便而改用 `innerHTML` 拼接外部或動態不可信資料。

## 13. 規格變更紀錄

| 版本 | 日期 | 變更類型 | 變更內容 | 影響範圍 | 審核狀態 |
|---|---|---|---|---|---|
| v1.0 | 2026-12-29 | 初版建立 | 建立完整 SDD，涵蓋需求、功能規格、狀態機、模組介面、視覺音效、版面無障礙、效能、隱私資安、部署 CI/CD、測試驗收、預設值限制 | 全專案 | 待審核 |

### 13.1 變更規則

- 任何影響玩法、分數、儲存、資安或部署的變更，都必須更新本文件對應章節。
- 版本號規則：文件結構或規則重大調整升級主/次版（如 v1.1）；文字修正可用小幅修訂記錄。
- 變更時需同步確認：單元測試、CI 檢查、驗收清單是否仍一致。

---

## 附錄 A：實作常數、碰撞、測試矩陣與安全控制（v1.1 補強）

本附錄為 v1.1 補強定案，優先於正文中未明確之實作細節。所有條文均為可驗收規格；實作、測試與 CI 必須直接採用以下數值與公式，不得自行改寫。

### A.1 亂數與可重現性

| 欄位 | 定案規格 |
|---|---|
| 亂數演算法 | 使用 `mulberry32(seed)`，可由 engine 注入 `rng()` |
| 回傳範圍 | 所有 `rand()` 回傳值必須為 `[0, 1)`（含 0，不含 1） |
| 預設 seed | 正式執行時由 `crypto.getRandomValues()` 產生 32-bit 無號整數作為 seed |
| 測試 seed | 單元測試與可重現序列測試固定使用 `seed=20261229` |
| 注入規則 | `engine` 不得直接呼叫 `Math.random()`；所有隨機判定必須透過注入的 `rand()` |

**可驗收條文**
- A1-1：給定相同 seed（20261229）與相同操作序列，生成結果（掉落類型、x、間隔）必須完全一致。
- A1-2：`rand()` 連續呼叫 10,000 次，結果必須全部落在 `[0, 1)`。
- A1-3：測試程式可替換 `rng` stub，不需修改 engine 內部程式碼。

### A.2 場地與座標常數

| 欄位 | 公式/定案值 |
|---|---|
| 場地寬 | `fieldW = min(W, 720)` |
| 場地 X | `field.x = (W - fieldW) / 2` |
| 縮放係數 | `s = clamp(fieldW / 390, 0.90, 1.15)` |
| 地板 Y | `floorY = H - max(18, safeBottom + 10)` |
| 接住判定 Y | `catchY = floorY - 78 * s` |
| 籃半寬 | `basketHalf = 52 * s` |
| 貓中心 X 限制 | `[field.x + 56 * s, field.x + fieldW - 56 * s]` |
| 貓移動跟隨 | `x += (targetX - x) * min(1, dt * 18)` |
| 鍵盤目標速度 | `520 * s` px/s |

**可驗收條文**
- A2-1：當視窗寬 `W=1440`，`fieldW` 必須為 720，`field.x` 必須為 360。
- A2-2：當視窗寬 `W=390`，`s` 必須為 1.0；當 `W` 小於 390，`s` 不得低於 0.90；當場地寬達 720，`s` 不得高於 1.15。
- A2-3：貓中心 `x` 不得超出 `[field.x + 56*s, field.x + fieldW - 56*s]`；拖曳與鍵盤輸入都套用同一限制。
- A2-4：每幀更新使用 `dt`（秒）計算跟隨公式；`dt` 異常大時 `min(1, dt*18)` 需限制為 1，避免瞬移穿牆。
- A2-5：鍵盤按住時，目標 X 以 `520*s*dt` 累加或減少，再套用邊界限制。

### A.3 碰撞判定與結算順序

| 欄位 | 定案規格 |
|---|---|
| 處理範圍 | 每幀只處理未 `resolved` 物件 |
| 排序規則 | 依 `y` 由大到小，再依 `id` 由小到大排序 |
| 命中條件 | `catchY - 10 ≤ item.y ≤ catchY + 26` 且 `|item.x - cat.x| ≤ basketHalf + item.r * 0.35` |
| 普通星/彩虹星命中 | 加分並標記 `resolved` |
| 烏雲命中 | 扣 1 命、連擊歸零、標記 `resolved` |
| 愛心命中 | `life < 3` 補 1 命；`life = 3` 時 `+20` 分且不動連擊；標記 `resolved` |
| 普通星漏接 | 中心 `y > catchY + 26` 且未 `resolved`：扣 1 命、連擊歸零、`missed+1`、標記 `resolved` |
| 彩虹星/愛心/烏雲漏過 | 中心 `y > catchY + 26` 且未 `resolved`：直接 `resolved`，不扣命、不加分、不改連擊 |
| 生命下限 | `life` 最低 0；達 0 進入結算，0.55 秒收尾後顯示結算畫面 |
| 同幀處理 | 依排序逐筆處理，不重複結算同一物件 |

**可驗收條文**
- A3-1：同一物件一旦 `resolved=true`，後續碰撞、漏接、得分、扣命邏輯都不得再次套用。
- A3-2：同幀有多個物件進入可命中區時，必須先處理 `y` 較大者；`y` 相同時處理 `id` 較小者。
- A3-3：普通星漏接與烏雲命中都會使 `combo=0`；彩虹星漏過不影響生命與連擊。
- A3-4：愛心命中時若 `life===3`，分數增加 20，`life` 仍為 3，`combo` 不變。
- A3-5：`life` 變為 0 時立即進入結算狀態機流程（`over` 收尾），但畫面可保留 0.55 秒收尾動畫後顯示結算面板；收尾期間不得再生成新物件。
- A3-6：碰撞判定使用物件中心 `(item.x, item.y)` 與半徑 `item.r`；不得使用未定義的圖片像素碰撞。

### A.4 生成公式與掉落參數

| 欄位 | 公式/定案值 |
|---|---|
| 時間累積 | `elapsed` 持續累積（僅 PLAYING） |
| 生成條件 | `spawnTimer ≥ interval` 才生成 |
| 間隔公式 | `interval = max(0.36, 0.86 - 0.055 * (level - 1)) * rand(0.82, 1.18)` |
| 等級公式 | `level = min(8, 1 + floor(caughtTotal / 12))` |
| 基礎速度 | `baseSpeed = min(430, 185 + 28 * (level - 1)) * s` |
| 類型速度倍率 | 彩虹 `×0.85`、愛心 `×0.80`、烏雲 `×0.90`、普通 `×1.00` |
| 同時上限 | 最多 14 個未結算物件 |
| 烏雲限制 | `elapsed < 4` 秒不出烏雲 |
| 烏雲機率 | `elapsed >= 4` 後 `cloudProb = min(0.20, 0.13 + 0.01 * (level - 1))` |
| 彩虹機率 | `0.06` |
| 愛心機率 | 僅在 `life < 3` 且 `elapsed - lastHeartAt >= 18` 時為 `0.025`；生成後更新 `lastHeartAt=elapsed` |
| 其餘 | 普通星 |
| 半徑（乘 s） | 普通 17、彩虹 22、愛心 17、烏雲 27 |
| X 範圍 | `[field.x + r + 18, field.x + fieldW - r - 18]` |
| 生成 Y | `-r - 12` |
| roll 順序 | 先彩虹、再烏雲、再愛心、其餘普通 |

**可驗收條文**
- A4-1：每次嘗試生成時先檢查未結算物件數；若已達 14 個，僅重置/累積計時器依實作策略處理，不得超出上限。
- A4-2：roll 使用單次 `r = rand()` 判定類型，判定順序固定為彩虹 → 烏雲 → 愛心 → 普通星。
- A4-3：當 `elapsed < 4` 秒，烏雲分支即使 roll 命中也視為不可用，該次應落入後續可用分支（愛心若符合條件則可，否則普通星）。
- A4-4：愛心資格條件為 `life < 3 && (elapsed - lastHeartAt >= 18)`；不符合時愛心機率視為 0，不佔用有效機率分支。
- A4-5：愛心實際生成後必須更新 `lastHeartAt = elapsed`；未生成不得更新。
- A4-6：生成 X 使用 `rand()` 映射到合法範圍：`x = minX + rand() * (maxX - minX)`，其中 `minX=field.x+r+18`、`maxX=field.x+fieldW-r-18`。
- A4-7：間隔、速度、半徑計算都必須套用對應公式與 `s` 縮放；彩虹/愛心/烏雲速度在 `baseSpeed` 基礎上乘各自倍率。

### A.5 計分與等級規則

| 欄位 | 定案規格 |
|---|---|
| 普通星得分 | `combo+1` 後 `mult = min(5, 1 + floor(combo / 4))`，得分 `10 * mult` |
| 彩虹星得分 | `combo+1` 後 `mult = min(5, 1 + floor(combo / 4))`，得分 `50 * mult` |
| 最高連擊 | `maxCombo = max(maxCombo, combo)` |
| 連擊重置 | 漏接普通星或撞雲時 `combo = 0` |
| 升級條件 | 每接 12 顆（普通+彩虹）升 1 級，即 `level=min(8,1+floor(caughtTotal/12))` |

**可驗收條文**
- A5-1：倍率只由 `combo` 決定，範圍固定 1 到 5。
- A5-2：彩虹星不斷連擊代表彩虹星命中不會重置連擊，且會正常增加連擊與倍率。
- A5-3：`caughtTotal` 僅計入普通星與彩虹星命中數；愛心、烏雲不計入升級顆數。
- A5-4：分數為整數累加，不使用浮點顯示誤差。

### A.6 單元測試案例矩陣

| 編號 | 案例 | 輸入 | 預期結果 |
|---|---|---|---|
| T01 | 連擊倍率邊界 | combo 0→1、3→4、7→8、15→16、19→20 | 倍率依序為 x1、x2、x3、x5、x5（20 仍為 x5） |
| T02 | 普通星得分 | combo 0 接普通星；combo 4 接普通星 | 分別 +10、+20 |
| T03 | 彩虹星得分與連擊 | combo 7 接彩虹星，再接普通星 | 彩虹星 +150（x3），連擊不中斷，下一顆依新連擊計算 |
| T04 | 愛心補命 | life=2 接愛心 | life=3，分數不因補命增加，連擊不變 |
| T05 | 滿命愛心 | life=3 接愛心 | life=3，分數 +20，連擊不變 |
| T06 | 漏接普通星 | 普通星 y>catchY+26 且未命中 | life-1，combo=0，missed+1 |
| T07 | 撞雲扣命 | 烏雲命中 | life-1，combo=0，物件 resolved |
| T08 | 第三次扣命結算 | life=1 時再扣命 | lives=0，狀態進入 over，0.55 秒收尾後顯示結算 |
| T09 | 前 4 秒無烏雲 | elapsed=3.99，固定 seed 連續生成 | 生成序列中不得出現烏雲 |
| T10 | 固定 seed 可重現 | seed=20261229，相同初始狀態與更新步進 | 生成類型、x、間隔序列完全一致 |
| T11 | localStorage 異常值 | 值為 `'abc'`、`'-5'`、`10000000`、缺失、JSON/parse 失敗 | 回傳預設 0 或夾住到合法範圍，不崩潰 |
| T12 | 同幀重複結算防護 | 同一物件同幀命中與漏接條件競爭 | 只結算一次，分數/生命/連擊僅套用一次 |

**測試實作要求**
- A6-1：至少實作 T01–T12 對應自動化測試；T01 可拆為多個 assertion。
- A6-2：碰撞與生成測試必須使用固定 `dt`、固定 `rand()` 序列或固定 seed。
- A6-3：測試不得依賴瀏覽器 DOM；engine 測試在 Node 執行。

### A.7 效能量測與降級

| 欄位 | 定案規格 |
|---|---|
| 載入量測 | 以 Chrome CDP 實測 `domContentLoadedEventEnd`、`loadEventEnd` |
| FPS 量測 | 以連續 5 秒 `requestAnimationFrame` 平均 FPS 為準 |
| 降級條件 | 連續 2 個 1 秒窗口平均 FPS < 50，粒子倍率降至 0.35 |
| 恢復條件 | 連續 3 秒平均 FPS ≥ 58，恢復原粒子倍率 |
| 檔案大小 | 以 `wc -c` 檢查單檔大小，以 dist 總量檢查總大小 |

**可驗收條文**
- A7-1：效能報告需記錄量測環境、瀏覽器版本、視窗尺寸、DPR、CDP 原始資料摘要。
- A7-2：降級只影響粒子效果，不得改變碰撞、得分、生命、生成規則。
- A7-3：`index.html` 與 dist 總量超標時，CI 必須失敗。

### A.8 CSP 與建置安全檢查

**完整 CSP 指令（定案）**

```text
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

**可驗收條文**
- A8-1：`index.html` 必須包含與上列語意一致的 CSP meta。
- A8-2：建置檢查不得出現無 `src` 的 `<script>`（禁止 inline script）。
- A8-3：建置檢查不得出現任何 `on*` 事件屬性（如 `onclick`、`onload`）。
- A8-4：建置檢查不得出現 `style="..."` 行內樣式屬性。
- A8-5：建置檢查不得出現 `http://` 或 `https://` 外部資源引用（HTML/CSS/JS 發佈檔）。
- A8-6：CI 必須將 A8-2 至 A8-5 作為阻擋條件，違規即失敗。

### A.9 localStorage 降級策略

| 欄位 | 定案規格 |
|---|---|
| 最高分 key | `orangeCatStars.best.v1` |
| 靜音 key | `orangeCatStars.muted.v1` |
| 解析失敗 | parse 失敗回預設值 |
| 最高分範圍 | clamp 到 `0..999999` |
| 讀寫例外 | `localStorage` 讀寫丟例外時改用記憶體 fallback，不顯示技術錯誤 |

**可驗收條文**
- A9-1：`best` 預設值為 `0`；`muted` 預設值為 `false`。
- A9-2：當 `best` 值為 `'abc'`、`'-5'`、`10000000`、空字串、`null`、`undefined` 或 parse 失敗，結果必須為合法數值（0 或夾住後值），且不得拋出未捕捉例外。
- A9-3：當瀏覽器阻擋 `localStorage`（例如隱私模式拋例外），遊戲仍可開始、遊玩、結算；設定僅保留於記憶體。
- A9-4：不得將錯誤堆疊、例外訊息或技術細節顯示給玩家；UI 僅顯示正常遊戲資訊。
- A9-5：靜音值僅接受明確布林語意；無法辨識時回退 `false`。

### A.10 CI 阻擋與回滾

| 欄位 | 定案規格 |
|---|---|
| verify job | 必須包含 `lint`、`test`、`security scan`、`build`、`大小預算` |
| deploy 條件 | `verify` 未通過不得 deploy |
| 分支限制 | `deploy` 僅允許 `main` 分支 |
| 回滾方式 | 以前一成功 commit 重跑 workflow，或 revert 後 push |

**可驗收條文**
- A10-1：CI workflow 必須將 `verify` 設為 `deploy` 的前置依賴（`needs: verify` 或等效機制）。
- A10-2：任一 verify 步驟失敗（含測試失敗、CSP/外部資源檢查失敗、大小超標）時，deploy job 不得執行。
- A10-3：Pull Request 可執行 verify，但不得觸發正式 deploy。
- A10-4：回滾操作需在紀錄中留下 commit SHA、執行人、時間與原因；回滾後仍須通過 HTTP 200 與首頁可互動檢查。
- A10-5：禁止手動上傳未經 verify 的產物覆蓋 GitHub Pages。

---

## 附錄 B：狀態機、介面契約、測試矩陣擴充與驗收細則（v1.2）

本附錄為 v1.2 定案補強，與附錄 A 共同作為實作與驗收依據。若正文與本附錄用語不同，以本附錄之正式狀態名稱與數值為準：正式狀態為 `ready / playing / paused / ending / over`（對應先前文件之 HOME/PLAYING/PAUSED/收尾/結算語意）。

### B.1 狀態機（正式轉移表）

| 起始狀態 | 觸發事件 | 新狀態 | 副作用（必須執行） |
|---|---|---|---|
| ready | 開始按鈕 / Space / Enter | playing | 重設 `score=0, lives=3, combo=0, maxCombo=0, caughtTotal=0, elapsed=0, spawnTimer=0, lastHeartAt=-Infinity, items=[], events=[]`；音效在首次手勢時解鎖 |
| playing | 暫停鈕 / P / Esc | paused | 設定暫停狀態；若由 `visibilitychange hidden` 觸發則 `autoPaused=true` |
| playing | `visibilitychange hidden` | paused | 自動暫停，`autoPaused=true`；凍結遊戲邏輯 |
| paused | 繼續鈕 / P / Esc | playing | 恢復遊戲；`lastTs=null`，丟棄回復瞬間 `dt` |
| paused | 重新開始 | playing | 依新局規則重設（同 ready→playing 副作用） |
| paused | 回首頁 | ready | 回到首頁畫面，保留最高分與靜音設定 |
| playing | `lives` 降至 0 | ending | `endingTimer=0.55`；期間不生成、不碰撞、不計分、不扣命；既有物件僅視覺下落；HUD 凍結 |
| ending | `endingTimer <= 0` | over | 更新最高分並寫入 storage；設定 `newRecord`；顯示結算；focus 移到「再玩一次」 |
| ending | `visibilitychange hidden` | ending | 凍結 `endingTimer`（不倒數） |
| ending | `visibilitychange visible` | ending | 續跑 `endingTimer`；`lastTs=null`，回復首幀 `dt=0` |
| over | 再玩一次 | playing | 依新局規則重設並開始 |
| over | 回首頁 | ready | 回到首頁，顯示最高分 |

**dt 雙重夾制（可驗收）**
- B1-1：主迴圈與 `engine.updateGame` 都必須執行 `clamp(dt, 0, 0.05)`。
- B1-2：從 paused/hidden 回復的首幀必須使用 `dt=0`，且 `lastTs=null` 後不得把停頓時間差帶入。
- B1-3：任何狀態下不得因大 `dt` 造成物件穿越碰撞區而未依排序結算。

**各狀態輸入規則**
| 狀態 | 允許輸入 | 禁止/忽略 |
|---|---|---|
| ready | 按鈕、Space、Enter（開始） | 遊戲移動不改變分數/生命 |
| playing | 左右移動、P、Esc、按鈕 | 無 |
| paused | 按鈕、P、Esc | 移動輸入不推進遊戲 |
| ending | 無（僅視覺） | 指標、鍵盤不影響玩法、不生成、不碰撞 |
| over | 按鈕（再玩一次/回首頁/音效） | 移動輸入不影響已結算局面 |

### B.2 連擊與生命完整表

| 事件 | 前置條件 | combo | maxCombo | life | 分數 | 其他副作用 |
|---|---|---:|---:|---:|---:|---|
| 普通星接住 | 命中 | `combo+1` | `max(maxCombo,combo)` | 不變 | `+10*mult` | `caughtTotal+1`；`mult=min(5,1+floor(combo/4))` 以更新後 combo 計算 |
| 彩虹星接住 | 命中 | `combo+1`（不斷連擊） | `max(maxCombo,combo)` | 不變 | `+50*mult` | `caughtTotal+1`；「不斷連擊」定義為 combo 加 1 且不清零 |
| 彩虹星漏接 | y > catchY+26 未命中 | 不變 | 不變 | 不變 | 0 | 僅 resolved |
| 愛心接住 | `life < 3` | 不變 | 不變 | `life+1` | 0 | resolved |
| 愛心接住（測試輔助） | `life == 3` | 不變 | 不變 | 不變 | `+20` 固定分 | 不乘倍率、不改 combo/maxCombo |
| 愛心漏接 | y > catchY+26 未命中 | 不變 | 不變 | 不變 | 0 | 僅 resolved |
| 烏雲命中 | 命中 | `0` | 不變 | `life-1` | 0 | resolved |
| 烏雲漏過 | y > catchY+26 未命中 | 不變 | 不變 | 不變 | 0 | 僅 resolved |
| 普通星漏接 | y > catchY+26 未命中 | `0` | 不變 | `life-1` | 0 | `missed+1`，resolved |

**邊界條文**
- B2-1：`life` 最低為 0，不得為負數。
- B2-2：`maxCombo` 只會增加或維持，不會因漏接/撞雲而下降。
- B2-3：倍率公式固定 `mult=min(5,1+floor(combo/4))`，combo 為 0 時倍率為 1。
- B2-4：普通星與彩虹星的加分使用更新後 combo 計算出的倍率。

### B.3 檔案樹與公開介面

**檔案樹（定案）**

```text
.
├─ index.html
├─ manifest.webmanifest
├─ icon.svg
├─ package.json
├─ .github/
│  └─ workflows/
│     └─ pages.yml
├─ src/
│  ├─ styles.css
│  ├─ engine.js
│  ├─ renderer.js
│  ├─ audio.js
│  ├─ storage.js
│  ├─ i18n.js
│  └─ main.js
├─ tests/
│  └─ *.test.mjs
└─ scripts/
   ├─ build.mjs
   └─ security-scan.mjs
```

**engine.js（純邏輯，禁止碰 DOM/window/localStorage/WebAudio）**

```js
export { mulberry32, clamp, comboMultiplier, levelForCaught, rollItemType, makeItem, resolveCollision }
export function createGame({ seed, width, height, safeBottom }) {}
export function startGame(state, { seed }) {}
export function resizeGame(state, { width, height, safeBottom }) {}
export function setTargetX(state, x) {}
export function nudgeTarget(state, dir, dt) {}
export function togglePause(state) {}
export function resumeGame(state) {}
export function returnToReady(state) {}
export function updateGame(state, dt) {} // 回傳事件陣列並存於 state.events
export function qualityStep(q, fps, dt) {}
```

**renderer.js**

```js
export function createRenderer(canvas) {
  return {
    resize(width, height, dpr),
    render(state, dt, events),
    resetEffects()
  };
}
```

**audio.js**

```js
export function createAudio() {
  return {
    unlock(),      // 首次 pointerdown/keydown/click 才可成功解鎖
    setMuted(bool),
    isMuted(),
    play(name, detail)
  };
}
```
- B3-1：AudioContext 不可用時必須靜默不崩潰，`play/unlock` 不得拋出未捕捉例外。

**storage.js**
- 公開介面：`readBest()`、`writeBest(value)`、`readMuted()`、`writeMuted(value)`。
- 必須包含記憶體 fallback；規則依附錄 A.9。

**i18n.js**
- 公開介面：`STRINGS`、`t(key, vars)`。
- 預設語系 `zh-TW`；缺 key 時回傳 key 本身或安全預設字串，不得拋錯。

**main.js**
- 負責 DOM、事件、rAF、HUD、overlay、focus trap、錯誤白名單。
- 禁止將未預期例外細節顯示給玩家；錯誤白名單僅允許可理解的通用提示。

**事件與音效映射**

| 類別 | 名稱 | 說明 |
|---|---|---|
| 事件 | `catch(normal/rainbow/heart/heal/overheal)` | 命中結果事件 |
| 事件 | `miss(normal)` | 普通星漏接 |
| 事件 | `cloudHit` | 撞雲 |
| 事件 | `levelUp` | 升等 |
| 事件 | `gameover` | 進入結算流程 |
| 事件 | `spawn` | 不需事件（內部狀態即可） |
| 音效 | `click,start,star,rainbow,heart,hurt,levelup,pause,gameover` | `star` 隨連擊升調 |

### B.4 無障礙可驗收數值

| 欄位 | 定案數值/規則 | 驗收方式 |
|---|---|---|
| 對比 | WCAG AA：一般文字 ≥ 4.5:1；大字與 UI 元件 ≥ 3:1 | `scripts` 檢查指定色票 pair |
| 觸控目標 | 所有可見互動元件 rect 寬高 ≥ 44px | CDP 實測 |
| 焦點順序 | overlay 內主按鈕 → 次要按鈕 → 音效；Tab 循環不逃出 modal；overlay 關閉才可到 HUD | 鍵盤手測 |
| focus 樣式 | `3px #FFE08A`，`offset 2px` | 視覺檢查/樣式檢查 |
| aria-label | icon 按鈕具 `aria-label` | DOM 檢查 |
| dialog | overlay `role="dialog"` `aria-modal="true"` `aria-labelledby` | DOM 檢查 |
| 生命 | `role="img"` + `aria-label` | DOM 檢查 |
| 分數 | 使用 `output` | DOM 檢查 |
| live region | `aria-live="polite"` 播報升等/新紀錄/遊戲結束 | 螢幕閱讀器/DOM 檢查 |
| canvas | 有 `aria-label` 與 fallback 文字 | DOM 檢查 |
| 背景隔離 | overlay 關閉時 `hidden`，並用 `inert` 隔離背景 | DOM/鍵盤檢查 |
| 動態偏好 | `prefers-reduced-motion` 減少裝飾動畫 | 模擬媒體查詢 |

**可驗收條文**
- B4-1：modal 開啟時焦點必須落在主按鈕；Tab 不可離開 modal。
- B4-2：modal 關閉後焦點回到觸發按鈕或合理的下一個可見控制項。
- B4-3：44px 為實測 rect 寬高，不得僅靠 CSS 變數宣告未套用。

### B.5 測試矩陣擴充

| 編號 | 類別 | 輸入/條件 | 預期結果 |
|---|---|---|---|
| E01 | 等值邊界 | `item.y == catchY-10`、`catchY+26` | 命中 |
| E02 | 等值邊界 | `item.y == catchY+26.01` | 未命中；若超出漏接線則依漏接規則 |
| E03 | 同幀排序 | 同幀多物件可結算 | 依 y 降序、id 升序逐筆結算 |
| E04 | 上限 | 同時未結算物件 14 個 | 不再新增第 15 個 |
| E05 | 公式邊界 | interval/速度/level | 間隔下限 0.36、速度上限 430、level=8 飽和 |
| E06 | 升等 | caughtTotal 11→12 | level 升 1 |
| E07 | 愛心冷卻 | `elapsed-lastHeartAt < 18` 或 `life==3` | 不生成愛心 |
| E08 | 暫停 | paused 狀態呼叫 updateGame | 不改變任何計時/位置/分數/生命 |
| E09 | dt 夾制 | `dt=5` 秒 | 實際以 0.05 計算 |
| E10 | ending 收尾 | ending 0.55 秒期間 | 不生成、不碰撞、不計分、不扣命，HUD 凍結 |
| E11 | 漏接保留連擊 | 彩虹/愛心漏接 | combo 保留 |
| E12 | qualityStep 降級 | 連續 2 個 1 秒窗口 < 50fps | `particleScale` 降至 0.35 |
| E13 | qualityStep 恢復 | 連續 3 秒 ≥ 58fps | `particleScale` 恢復 1 |
| E14 | 音效解鎖 | 首次互動前後 | 首次 pointerdown/keydown/click 前不解鎖；之後可解鎖 |
| E15 | storage 例外 | localStorage 丟例外 | fallback 生效，不崩潰 |

**覆蓋率門檻（可驗收）**
- B5-1：`engine.js` 行覆蓋率 ≥ 90%。
- B5-2：`engine.js` 分支覆蓋率 ≥ 85%。
- B5-3：以 `node --test --experimental-test-coverage` 實測；未達門檻視為 verify 失敗。

### B.6 效能驗收

| 欄位 | 定案 |
|---|---|
| 測試環境 | Chrome 159 headless Linux |
| 視窗 | 390×844 DPR2 與 1440×900 DPR1 |
| 量測方式 | CDP 量 `domContentLoaded/load` 與連續 5 秒 rAF frame time |
| 報告欄位 | avg FPS、p95 frame time、worst frame |
| 軟性 gating | avg FPS ≥ 45 且 worst ≤ 250ms；未達自動重試 1 次 |
| 真實目標 | 真實手機目標 60fps |
| 檔案大小 gating | `index ≤ 40KB`、`dist 總量 ≤ 250KB` |

**可驗收條文**
- B6-1：兩種視窗尺寸都需產出報告；任一缺漏視為驗收未完成。
- B6-2：重試僅 1 次，需保留首次與重試結果。
- B6-3：軟性 gating 未達且重試仍未達時，需標記為效能風險，不得宣稱通過。

### B.7 CSP 與安全掃描

**CSP（GitHub Pages 無法設 HTTP 標頭，採 meta CSP）**

生效指令（全列）：
`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`

**已知限制（必須明確揭露）**
- `frame-ancestors` 與 `report-uri` 在 meta CSP 無效；本專案明確列為已知限制，不宣稱有效。
- 不做報告收集。

**`scripts/security-scan.mjs`（零外部相依）規則**
- 禁止：`eval`、`new Function`、`document.write`、`innerHTML` 賦值、外部 `http(s)` 資源、無 `src` script、`on*` 屬性、`style` 屬性、密鑰樣式（`AKIA`、私鑰、`api_key`、`password`、`ghp_`、`sk-`）。
- 任一 HIGH 即失敗，不得部署。
- 例外須工廠監督者書面核准，並記於 `HANDOVER-STATE`。

**SCA / DAST**
- SCA：runtime dependencies 為 0，`npm ls --omit=dev` 為空即通過。
- DAST：靜態伺服器回應 HTTP 200、CSP meta 存在、查詢字串不被寫入 DOM。

### B.8 零技術 30 秒驗收清單

請用白話依序操作，每步都應在 30 秒內完成整體流程：

1. **開啟頁面**：一打開就看到遊戲名稱和「開始」按鈕。
2. **開始遊戲**：點「開始」，畫面上的橘貓可以左右移動。
3. **接到星星**：拖曳橘貓接到至少 1 顆星星，分數有增加。
4. **暫停再繼續**：按「暫停」，畫面停住；再按「繼續」，遊戲接著進行。
5. **看到結算**：讓愛心用完後，畫面出現這一局分數和「再玩一次」。
6. **再玩一次**：按「再玩一次」，分數從 0 重新開始。

**驗收條文**
- B8-1：清單每一步都不得要求開啟開發者工具、輸入指令或理解程式術語。
- B8-2：若任一步驟無法完成，視為該版本不可交付。

---

## 附錄 C：事件流、音效、無障礙閘門與生命週期定案（v1.3）

本附錄優先於正文與附錄 A/B 之衝突處。

### C.1 事件生命週期

`updateGame(state, dt)` 的事件處理採「單幀產生、單幀消費、不重播」原則。

| 時機/狀態 | 規則 |
|---|---|
| `updateGame(state, dt)` 每幀第一步 | 先令 `state.events = []`，再依本幀結果 push 事件 |
| `ready / paused / over` | 直接回傳空陣列，`state.events` 亦為空 |
| `ending` | 僅可能產生 `gameover` 事件（於 ending→over 轉移當幀） |
| `startGame / returnToReady` | 重設 `events=[]` |

**main 消費規則（可驗收）**
- C1-1：main 每幀只消費一次當幀 `state.events` 的複本，傳給 renderer、audio、HUD 後不保存、不重播。
- C1-2：音效與粒子只由當幀事件觸發，不得由累積歷史事件觸發。
- C1-3：同一事件物件不可被跨幀快取重用。

**新增測試**
- C1-T1：同一事件只消費一次。
- C1-T2：下一幀不重播上一幀事件。
- C1-T3：paused 時 `events` 為空。

### C.2 事件 → 音效一對一表

**engine 事件（唯一來源）**

| 事件 | payload | 對應音效 | HUD/粒子 |
|---|---|---|---|
| `catch` | `{ itemType:'star', points, combo, x, y }` | `star` | 由 main/renderer 消費同事件 |
| `catch` | `{ itemType:'rainbow', points, combo, x, y }` | `rainbow` | 由 main/renderer 消費同事件 |
| `catch` | `{ itemType:'heart', points, combo, x, y }` | `heart` | 由 main/renderer 消費同事件 |
| `miss` | `{ itemType:'star', x, y }` | `hurt` | 由 main/renderer 消費同事件 |
| `cloudHit` | `{ x, y }` | `hurt` | 由 main/renderer 消費同事件 |
| `levelUp` | `{ level }` | `levelup` | 由 main/renderer 消費同事件 |
| `gameover` | `{ score, caughtTotal, maxCombo, level }` | `gameover`（僅 ending→over 時播放） | 由 main/renderer 消費同事件 |

**main 直接 UI 音效（不進 engine 事件流，避免重播）**

| UI 動作 | 音效 | 規則 |
|---|---|---|
| 一般按鈕（繼續/重新開始/回首頁/再玩一次/靜音切換） | `click` | 由 UI 層直接播放 |
| 開始按鈕按下並 `startGame` 後 | `start` | 播放 `start`，不另播 `click` |
| playing→paused | `pause` | 播放 `pause`；恢復不播 |

**可驗收條文**
- C2-1：engine 不得產生 UI 音效事件。
- C2-2：UI 音效不得寫入 `state.events`。
- C2-3：`gameover` 音效只在 ending→over 轉移時播放一次。

### C.3 無障礙納入 verify 閘門

verify 必須執行 `npm run ci`（lint、單元、a11y 靜態、安全掃描、build、Chrome E2E），任一失敗不得 deploy。

| 案號 | 檢查欄位 | 通過標準 | 執行方式 |
|---|---|---|---|
| A11Y-1 | 色票對比 | 以 `tests/a11y.test.mjs` 計算 CSS 變數指定 pair：一般文字 ≥ 4.5:1、大字/UI ≥ 3:1 | 靜態測試 |
| A11Y-2 | 觸控目標 | 所有可見互動元件 rect 寬高 ≥ 44px | `scripts/e2e.mjs` + Chrome CDP |
| A11Y-3 | focus trap | overlay 開啟時 Tab/Shift+Tab 循環不逃出 modal | `scripts/e2e.mjs` + Chrome CDP |
| A11Y-4 | 背景隔離 | overlay hidden 與背景 `inert` 切換正確 | `scripts/e2e.mjs` + Chrome CDP |
| A11Y-5 | live region | `aria-live="polite"` 於升等/新紀錄/遊戲結束更新文字 | `scripts/e2e.mjs` + Chrome CDP |
| A11Y-6 | 焦點與動態偏好 | `:focus-visible` 3px `#FFE08A` 與 `prefers-reduced-motion` 規則存在 | `scripts/e2e.mjs` + Chrome CDP |

- C3-1：A11Y-2～A11Y-6 由 `scripts/e2e.mjs` 以 Chrome CDP 實測。
- C3-2：Chrome 不存在時採 fail-closed，CI 必須失敗並阻擋部署。
- C3-3：a11y 失敗視同 verify 失敗，不得以人工口頭確認取代。

### C.4 防穿隧

| 參數 | 值 |
|---|---|
| 命中帶 | `[catchY - 10, catchY + 26]`，高度 36px |
| 最大速度 | `430 * s` |
| `s` 上限 | `1.15` |
| `dt` 上限 | `0.05` |
| 單幀最大位移 | `430 * 1.15 * 0.05 = 24.725px < 36px` |

**結論**：單幀最大位移 24.73px 小於命中帶高度 36px，因此在 dt 夾制生效下，不可能整幀越過命中帶而漏判。

**新增回歸測試**
- C4-T1：以最大速度與 `dt=0.05` 連續更新，至少有一幀落在命中帶。
- C4-T2：同一物件多幀停留命中帶只結算一次。
- C4-T3：`catchY-10` 上方未命中時不得扣命或結算。
- C4-T4：`y == catchY + 26.01` 才判漏接（依既有邊界規則）。

### C.5 移除滿命愛心 +20 死路徑

本節覆寫附錄 A/B 中任何「滿命愛心 +20」描述。

| 欄位 | 定案 |
|---|---|
| 正式規則 | 愛心僅在 `lives < 3` 生成，接住補 1 命、不加分、不動 `combo/maxCombo` |
| HUD/計分表 | 不再顯示或計算滿命愛心 +20 |
| 測試注入防禦 | 若測試注入 `life==3` 的愛心，命中僅 `resolved`，不加分、不改生命/combo、不產生 `catch` 事件 |

**可驗收條文**
- C5-1：正式生成條件必須包含 `life < 3`，正常遊玩不可出現滿命愛心。
- C5-2：所有文件、測試、HUD 文案不得再稱「滿命 +20」。
- C5-3：`resolveCollision` 遇到 `life==3` 的 heart 輸入時，狀態除 `resolved` 外不得變更。

### C.6 音效參數表

| 音效 | 頻率/波形 | 時長 | Gain | 備註 |
|---|---|---:|---:|---|
| `click` | 660Hz sine | 0.045s | .05 |  |
| `start` | C5-E5-G5 (523.25/659.25/783.99Hz) triangle | 各 0.09s | .09 | 依序 |
| `star` | 基礎 523.25Hz，每連擊升 1 半音 `2^((min(combo,12)-1)/12)` | 0.12s | .08 | sine+triangle |
| `rainbow` | 783.99/987.77/1174.66/1567.98Hz triangle | 各 0.07s | .09 | 依序 |
| `heart` | 659.25→880Hz sine | 各 0.12s | .08 |  |
| `hurt` | sawtooth 196→98Hz | 0.25s | .10 | lowpass |
| `levelup` | 783.99/880/987.77/1174.66Hz triangle | 各 0.08s | .08 | 依序 |
| `pause` | 392→293.66Hz sine | 0.10s | .06 |  |
| `gameover` | 392/329.63/261.63/196Hz triangle | 各 0.18s | .09 | 於 ending→over 播放 |

**靜音與 AudioContext 規則**
- C6-1：`setMuted(true)` 在 0.03s 內將 `masterGain` ramp 至 0，之後不再排程新音。
- C6-2：已排程短音在靜音生效後結束，不得持續可聽見輸出。
- C6-3：unmute 時 `masterGain` ramp 回 1.0。
- C6-4：AudioContext 整個 session 重用；首次手勢 unlock 並 resume；不可用時靜默不崩潰。

### C.7 i18n

**STRINGS['zh-TW'] 最少鍵值**
`app.title`、`app.subtitle`、`howto.move`、`howto.catch`、`howto.avoid`、`ready.best`、`btn.start`、`btn.resume`、`btn.restart`、`btn.home`、`btn.replay`、`hud.score`、`hud.combo`、`hud.level`、`hud.lives`、`sound.on`、`sound.off`、`pause.title`、`pause.hint`、`over.title`、`over.newRecord`、`over.catchLabel`、`over.comboLabel`、`over.levelLabel`、`toast.levelUp`、`hint.touch`、`hint.desktop`、`a11y.canvas`、`a11y.pause`、`a11y.soundOn`、`a11y.soundOff`、`a11y.hearts`。

**插值範例**
- `t('hud.combo',{mult})` → `連擊 ×{mult}`
- `t('toast.levelUp',{level})` → `夜晚 {level} 級！星星變快了`
- `t('over.catchLabel',{count})` → `接住 {count} 顆星`

**解析與安全規則**
- C7-1：`?lang=` 僅接受支援語系；否則 `navigator.language` 開頭為 `zh` 者用 `zh-TW`，其餘回退 `zh-TW`（本版僅完整支援 `zh-TW`）。
- C7-2：缺鍵先回退 `zh-TW`，再無則回傳鍵名且不丟錯。
- C7-3：插值以純文字取代，不使用 `innerHTML`。

### C.8 生命週期

| 欄位 | 定案 |
|---|---|
| rAF | App 啟動只建立 1 個 rAF 迴圈 |
| 事件監聽 | 只建立 1 組事件監聽 |
| AudioContext | 最多 1 個，整個 session 重用 |
| 重開局 | `startGame` / 再玩一次 / `returnToReady` 只重設 engine、呼叫 `renderer.resetEffects()` 清空粒子/浮字/震動，重用同一 AudioContext 與監聽，不新增 rAF 或監聽器 |
| 靜態狀態 | `ready / paused / over` 仍由同一 rAF 繪製靜態背景，但不推進遊戲計時 |

**E2E debug 檢查**
- C8-1：`window.__catGame.debug()` 檢查重開後 `rafGeneration=1`、`listenersRegistered=1`、`audioContexts<=1`、`particles=0`。

### C.9 GitHub Pages 點擊劫持補償

- C9-1：頁面零 iframe、零 object/embed、零表單外送、零外部連結與第三方嵌入、零外部資源。
- C9-2：無登入、無金流、無敏感操作，故 `frame-ancestors` 無法由 meta 強制之風險有限。
- C9-3：此已知限制必須記入 `HANDOVER-STATE` 風險欄。
- C9-4：E2E 檢查 `iframe`、`form[action]`、外部 `a[href]` 數量為 0。

### C.10 DAST 網路層

`scripts/e2e.mjs` 以 CDP Network 攔截所有請求，並產出 `evidence/dast-network.json`。

| 檢查 | 通過標準 |
|---|---|
| 同源 | 全部請求同源（本機 `http://127.0.0.1:8765` 或部署 Pages 網域） |
| 外部網域 | 零外部網域 |
| 混合內容 | 零混合內容 |
| console error | 零 console error |
| HTTP 狀態 | 零 HTTP ≥ 400（favicon 必須存在） |
| 證據 | 請求清單存 `evidence/dast-network.json` |

- C10-1：任一條件未通過不得部署。
- C10-2：E2E 必須輸出可追溯的請求清單（URL、method、status、resourceType）。
