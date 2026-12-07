# 抬頭寶 · SkySummit

白天認山，晚上認星。先用同一套「真北方位角＋仰角」把月亮、亮星和山稜放進觀測窗。

目前試玩版：**0.0.1**（建置 **20261207.001**）。可先看 [開發沿革](history.md)、[版本變更](changelog.md) 或 [看板娘原始提示詞](avatar_prompt.md)。

## 跑起來

需要 Node.js 22+。部署靜態站須把 .mjs 以 JavaScript 的 MIME 類型送出。

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
```

開 http://127.0.0.1:4173/ 。固定臺中測試點和演示時刻打開就能找月亮；按「回到現在」用真實時間。「月相演示」可切到眉月、上弦月和接近滿月的三個時刻；亮側朝向太陽，月亮圖示為放大的示意。用滑鼠或手指拖動，「找月亮」可回到月亮方位，若它在地平線或稜線下，只報方位、不假裝看得到。E8 地圖是可選的觀測點與視線預覽。

手機定位與方向感測須部署到 HTTPS 才能測（localhost 僅限目前裝置）。位置只存在頁面記憶體，不用帳號、不存軌跡、不使用相機。打開 E8 或地形才會向資料供應站發出請求，地形圖磚可反映約略觀測區域。對月校正只校水平角，實機 iOS / Android 未驗收。

## 版號

- 產品版號從 `0.0.1` 開始，用來表示功能版本。
- 建置號用台北日期加三位序號：`YYYYMMDD.NNN`。同一天重新打包遞增序號，隔天從 `.001` 開始，不要求每次重打都改產品版號。
- [version.json](version.json) 記錄產品版號、建置號與 Android 的遞增安裝碼。產品版號有變時，以 `npm.cmd version <版號> --no-git-tag-version` 同步 npm 版本，再更新 version.json。每次交付新 APK 都要提高 Android 安裝碼，讓既有測試版能更新。封面後的頁尾會顯示產品版號與建置號。

## 地形

「載入地形」預設讀 3WA 提供的國土測繪中心臺灣 20 m DTM。這是地形取樣的示範，不是 20 m 精度的完整山稜曲線。要改用 Cesium World Terrain，先將 `config.example.mjs` 複製成 `config.local.mjs`，填入僅供瀏覽器的 ion token（只讀、只許所需來源與資產），再建置。不要放私密或廣權限 token；`config.local.mjs` 與 `dist/` 不進 Git。World Terrain 尚未以實際 ion 權杖驗收。

第一版每 5° 做一條有界取樣，地平線輪廓只是粗估，不判斷建物、近處窄稜、雲霧與日光；不作導航用途。DTM 地表高度與原始 GNSS 高度須查垂直基準才能精對，先以取樣地面＋1.65 m 作測站視高。地形讀不到就保留天文計算並標註狀態。

## 可重複的驗收

- 固定測站 24.143°N、120.674°E，2026-12-24 20:00（台北）：月亮約方位 72.3°、仰角 29.9°。點「找月亮」準星應對到月亮。NASA JPL Horizons 對照（目標 301、地理站點 90 m、無大氣折射）：72.276661°、29.849192°、照亮 99.52986%；本程式仰角含標準折射。
- 開 E8：觀測點與視線應顯示；拖曳觀測窗，視線應隨之改變。
- 下一階段：正式手機感測器實測、接已核對的山峰名錄與海拔來源，同一觀測點驗兩座可見山和一座被遮山，對照 DEM、照片及真北。

天文計算：[Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy)（MIT，發佈檔保留原始授權）。星表首顆亮星：[SIMBAD Sirius](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=Sirius)。

## Android 試玩 APK

同一套天空圖包在 Android App 內，開啟就看到看板娘封面。「開始觀測」後可手動拖曳，或點「手機指向」接 Android 旋轉感測器；磁北仍可能有偏差，戶外可以用「對月校正」。GPS 只有點定位才請求權限，不儲存。開封面和天文計算可離線；E8 與地形需要連線。

Android 11（API 30）以上。Windows 編譯需要 JDK 17+、Android SDK 35、Gradle 8.11.1。先在根目錄 `npm.cmd ci` 與 `npm.cmd run build`，再到 `android/` 執行 `gradle :app:assembleDebug`。APK 位於 `android/app/build/outputs/apk/debug/app-debug.apk`，是開發簽章的試玩檔，不是商店版。打包刻意排除本機 ion token；Android 試玩使用臺灣 DTM。尚需 Android 實機驗證方向、定位和地形。

看板娘與圖示原始提示詞見 [avatar_prompt.md](avatar_prompt.md)，App 用圖位於 `art/`。
