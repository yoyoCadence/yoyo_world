# YOYO 世界 · 永恆落日

語言：繁體中文 | [English](README.en.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

一個 three.js 體素世界：永遠停留在日落時分的 Minecraft 風格克隆。

## 畫面

> 實機截圖，`npm run dev` 後拍攝。

![起始畫面](docs/screenshots/start.png)

進場畫面：世界在背景即時生成（右下角的百分比跑完才可進入），操作說明直接寫在這裡。

![永恆落日](docs/screenshots/world.png)

出生在海岸線上空、預設滑翔俯瞰世界。太陽固定在落日角度，所以海面永遠是這個顏色。
下方是方塊快捷列與滑翔速度；地形（大陸 / 丘陵 / 山脈 / 森林與海岸線）由 simplex 雜訊即時生成。

## 執行

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 產物在 dist/
npm test         # 單元測試（node --test，不需瀏覽器）
```

## 玩法

出生在海岸線上空，預設滑翔，俯瞰世界緩緩下降；落地（或入海）後切換為步行 / 游泳。

| 操作 | 按鍵 |
| --- | --- |
| 視角 / 移動 | 滑鼠 / WASD，Shift 疾跑 |
| 跳躍 | 空白鍵（空中再按一次 → 展開滑翔） |
| 火箭起飛 | F（任意時刻衝天再滑翔） |
| 破壞 / 放置 | 左鍵 / 右鍵（長按連續） |
| 選擇方塊 | 1–9 或滾輪 |
| 拍照（存成 PNG，不含介面） | P |
| 在看著的地方蓋一座落日燈塔 | B |

你放置與破壞的方塊會自動存在瀏覽器的 localStorage（每 10 秒、切走分頁或關閉頁面時），下次打開會原樣出現。想重來就清除這個網站的資料。

## 結構

- `src/terrain.js` — simplex 雜訊地形：大陸 / 丘陵 / 山脈 / 森林，大海與海岸線
- `src/world.js` + `src/mesher.js` — 區塊串流載入、面剔除網格化、逐頂點 AO
- `src/sky.js` — 天穹著色器：晚霞漸層、HDR 橙色日輪、卷雲
- `src/water.js` — 海面著色器：波紋法線、菲涅爾反射、通向地平線的日光路
- `src/materials.js` — 給標準材質注入方向性霧效（朝陽金 / 背陽粉紫）
- `src/main.js` — 裝配 + 後處理（UnrealBloom、調色暗角、ACES）
- `src/save.js` — 方塊修改的自動存檔（只存差異，地形由種子重建）
- `test/unit/` — 單元測試：方塊修改在區塊卸載與重新整理後保留、高速滑翔不穿牆、壞掉的存檔不會讓遊戲當掉
- `test/` — puppeteer 無頭自檢腳本（截圖 + 互動測試），`node test/shot.mjs`

貼圖全部由 canvas 程序化生成，沒有外部素材。
