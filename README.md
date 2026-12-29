# 橘貓接星星（Orange Cat Catches Stars）

> 打開就能玩的手機網頁小遊戲：拖曳提著編織籃的橘貓，接住掉下來的星星、避開烏雲，一起點亮今晚的夜空。

- **線上遊玩（GitHub Pages）**：<https://shen-yang-tw.github.io/orange-cat-stars-catcher/>
- **本機區網預覽**（交付期間）：<http://192.168.72.119:8765/>（伺服器已開啟，監聽 `0.0.0.0:8765`）
- **隱私等級**：T1 一般公開；零個資、零帳號、零追蹤、零金流；最高分與音效偏好只存在瀏覽器 `localStorage`。
- **技術**：原生 HTML5 Canvas 2D + Web Audio API + ES Modules；零框架、零外部套件、零 CDN、零外部字型與圖片；Node 內建測試；GitHub Actions 自動驗證並部署 GitHub Pages。

> 提醒：GitHub Pages 是公開連結，**知道這個連結的人都能看，請勿放置機密或個人資料**。

## 怎麼玩（3 秒看懂）
1. 點「開始接星星」。
2. 手指按住畫面左右滑動（桌機可用滑鼠移動，或鍵盤 `←` `→`／`A` `D`）移動橘貓。
3. 接住普通星星 **+10**、彩虹星 **+50**（不斷連擊）、愛心補 1 顆心；連擊每 4 顆提升 1 倍（最高 ×5），每接 12 顆升 1 個夜晚等級（最多 8 級）。
4. 避開烏雲；漏接普通星或撞到烏雲扣 1 顆心，3 顆心用完就結算。按暫停鈕或 `P`／`Esc` 可暫停，切換分頁會自動暫停。

## 本機執行
```bash
# 1. 建置 dist/（含大小預算與打包衛生檢查）
npm run build

# 2. 啟動靜態伺服器（手機連同一個 Wi-Fi 時，開 http://<電腦區網IP>:8765/）
python3 -m http.server 8765 --bind 0.0.0.0 --directory dist

# 3. 完整驗證（需要伺服器已啟動、Google Chrome 可用；Chrome 不存在會 fail-closed）
npm run ci
```

個別指令：
| 指令 | 說明 |
| --- | --- |
| `npm run lint` | JS 語法、CSS 結構、HTML 語意、manifest、禁用詞靜態檢查 |
| `npm test` | Node 內建測試（engine、storage、i18n、a11y 對比） |
| `npm run test:coverage` | 測試＋`engine.js` 覆蓋率門檻（行 ≥90%、分支 ≥85%） |
| `npm run scan` | 零相依安全掃描：密鑰、SAST、外部資源/內聯、CSP、SCA、點擊劫持補償 |
| `npm run build` | 產生 `dist/` 並檢查 `index.html ≤ 40KB`、`dist` 總量 ≤ 250KB |
| `npm run e2e` | Chrome CDP 實跑：390×844 觸控與 1440×900 滑鼠/鍵盤、44px、焦點陷阱、inert、live region、效能、網路、截圖 |
| `npm run serve` | 啟動 `dist/` 靜態伺服器（`0.0.0.0:8765`） |

## 專案結構
```text
index.html                 單頁遊戲入口（嚴格 CSP、無 inline script/style）
manifest.webmanifest       PWA manifest（可加到主畫面）
icon.svg / icons/          原創橘貓接星星圖示
src/engine.js              純邏輯引擎（計分、連擊、碰撞、生成、狀態機、品質降級）
src/renderer.js            Canvas 2D 繪圖（夜空、橘貓、籃子、掉落物、粒子與浮字）
src/audio.js               Web Audio 合成音效（首次手勢解鎖，整場重用）
src/storage.js             localStorage 安全包裝（損毀或例外時記憶體 fallback）
src/i18n.js                字串集中（zh-TW；缺鍵／未知語系安全回退）
src/main.js                DOM、輸入、單一 rAF 主迴圈、無障礙、錯誤白話提示
src/styles.css             設計樣式與響應式版面
tests/                     Node 單元與靜態無障礙測試
scripts/                   零相依 lint／coverage／security-scan／build／e2e（Chrome CDP）
.github/workflows/pages.yml 驗證→部署 GitHub Pages（PR 只驗證）
SDD.md / TDD.md            規格與測試計畫（v1.3，含附錄 A/B/C）
HANDOVER-STATE.md          工廠總帳（必讀、派工、三閘門、證據、備份）
README-DELIVERY.md         一頁交付報告
evidence/                  所有實跑證據（測試、弱掃、建置、E2E、截圖、部署）
screenshots/               手機與電腦實跑截圖
```

## 安全與隱私設計
- 嚴格 CSP（`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`）。
- 無 `eval`／`new Function`／`document.write`／`innerHTML` 指派；DOM 文字更新一律 `textContent`；無外部連線、追蹤器、iframe、表單或外部連結。
- GitHub Pages 無法設定 HTTP 標頭，CSP 以 `<meta>` 實作；`frame-ancestors`／`report-uri` 在 meta 無效，已以零嵌入、零表單、零外部資源補償並記錄於 `HANDOVER-STATE.md` 的已知風險。
- 音效以 Web Audio 即時合成；無音檔；`prefers-reduced-motion` 降低裝飾動態。
- 全域錯誤只顯示白話提示並暫停遊戲，不上傳任何資料。

## 授權與致謝
本專案為原創作品：橘貓、籃子、星空、村莊與所有介面圖示皆以程式與向量繪製，無使用外部素材。可自由用於個人遊玩與作品展示。
