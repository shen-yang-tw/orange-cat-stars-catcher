# SDD.md — 橘貓接星星 軟體設計文件

## 1. 文件資訊與風險分級

| 欄位 | 內容 |
|---|---|
| 文件名稱 | SDD.md（Software Design Document） |
| 專案名稱 | 橘貓接星星（Orange Cat Catching Stars） |
| 文件版本 | v1.0 |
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

| 項目 | 規格 | 驗收條件 |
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

| 項目 | 規格 | 驗收 |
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

### 8