# 抬頭寶 · SkySummit

**作者：阿寶｜點子：羽山**

白天認山，晚上認星。用手機朝向、月相、亮星與地形輪廓看眼前的天空。

目前試玩版：**0.0.2**（建置 **20261207.002**）。[開發沿革](history.md) · [版本變更](changelog.md) · [看板娘原始提示詞](avatar_prompt.md)

## 畫面預覽

| 觀星・找月亮 | 目前位置・EasyMap8 | 指北針 |
| :---: | :---: | :---: |
| <a href="docs/screenshots/sky.png"><img src="docs/screenshots/sky.png" width="230" alt="觀星頁的月亮、山稜和找月亮箭頭"></a> | <a href="docs/screenshots/map.png"><img src="docs/screenshots/map.png" width="230" alt="EasyMap8 地圖上的示範定位與朝向"></a> | <a href="docs/screenshots/compass.png"><img src="docs/screenshots/compass.png" width="230" alt="指北針以示範感測資料顯示真北與手機朝向"></a> |

以上為 0.0.2 的手機版面截圖。觀星畫面使用月相演示，定位與羅盤使用示範資料，未使用實機相機。底圖：[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。

## 怎麼玩

- **觀星 AR**：Android 開啟即用目前時間與手機指向，並嘗試載入地形。相機與位置第一次仍需系統許可。後置相機透明度預設 50%，0% 是原畫，100% 隱藏畫面；相機開關可以完全停止預覽。可從左上角重看封面。
- **找月亮**：箭頭閃三次，跟著手機轉向更新；接近準星就隱藏。月亮沉到地平線或取樣山稜以下時只提示原因，不強制轉畫面。
- **目前位置**：EasyMap8 搭配 OSM，顯示定位點和朝向。舉起手機用相機所指方向，平放則用手機頂端。Android 在前景以約 5 秒間隔請求定位，實際收到新座標由系統與訊號決定。地圖可拖曳，按「回到定位點」回到目前 GPS。
- **指北針**：平放手機，以頂端為指向；取得有效位置時用磁偏角估算真北，否則顯示磁北。手機羅盤可能受周遭金屬影響。
- **星空**：38 個計算目標（月亮、五顆行星、天狼星及 31 顆新增亮星），包括金星、木星、北極星、北斗七星、南十字星和獵戶腰帶。只畫地平線及取樣山稜以上的目標；圖上能定位，不表示肉眼可見。「月相演示」使用固定臺中位置與時刻，返回現在可繼續實地觀測。

相機畫面不錄影、不上傳；離開 AR 頁籤、進入月相演示或切到背景就停止預覽。沒有背景定位，不記錄軌跡。E8 和地形需要網路，瓦片查詢會反映觀測區域。Android 的網路圖台與觀星畫面分在不同網頁來源，圖台不能讀相機與原生定位通道；開啟地圖時會將顯示用座標交給該圖台。

## Web 預覽與 Android 編譯

需要 Node.js 22+，靜態站須以 JavaScript MIME 類型送出 .mjs。

~~~powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd start
~~~

打開 http://127.0.0.1:4173/ 。瀏覽器預覽可手動拖動星空、查地圖，或在 HTTPS 上自行按定位和手機指向；後置相機 AR 需要 Android APK。手機指向的疊圖是近似，未針對每種鏡頭做標定。

Android 11（API 30）以上。Windows 編譯需要 JDK 17+、Android SDK 35、Gradle 8.11.1。完成網頁建置後，在 android/ 執行 gradle :app:assembleDebug，輸出 android/app/build/outputs/apk/debug/app-debug.apk（開發簽章試玩檔）。本機 ion 權杖不會打包進 APK。實機相機、定位精度與方向仍待驗。

## 版號

- 產品版號從 0.0.1 開始。建置號採臺北日期 YYYYMMDD.NNN；同一天重新建置遞增，隔天從 .001 開始。
- [version.json](version.json) 記錄產品版號、建置號、Android 安裝碼。產品版號有變時先執行 npm.cmd version <版號> --no-git-tag-version 同步 npm 版號，再寫入 version.json。每次交付新 APK 都提高 Android 安裝碼。

## 地形與資料來源

- 預設使用 3WA 提供的國土測繪中心臺灣 20 m DTM，透過 Cesium 每 5°、最遠 75 km 做粗取樣，不是 20 m 精度的山稜，也不判斷建物。定位移動一段距離才重新取樣，不會每 5 秒重抓地形。讀取失敗時改用平地平線，不作導航用途。地形取樣地面＋1.65 m 僅用於輪廓；GPS 高程和 DTM 的垂直基準未校正。
- 瀏覽器要改用 Cesium World Terrain，可將 config.example.mjs 複製為 config.local.mjs，填入限讀、限來源與資產的瀏覽器 ion 權杖再建置。勿放私密或廣權限權杖，這個檔案不進 Git。實際 ion 權杖仍待驗。
- 天文：[Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy)（MIT）、[SIMBAD Sirius](https://simbad.cds.unistra.fr/simbad/sim-id?Ident=Sirius)、[Hipparcos 星表](https://heasarc.gsfc.nasa.gov/W3Browse/all/hipparcos.html)。亮星表使用近似 J2000 位置，進動與章動轉換，不逐星修正自行與周年視差。
- 地圖：[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。OSM 公用磚服務僅從地圖視窗逐圖請求，不預抓、不支援離線打包。[圖磚使用政策](https://operations.osmfoundation.org/policies/tiles/)。

## 可重複的驗收

- 「月相演示 → 滿月」：臺中 24.143°N、120.674°E，2026-12-24 20:00（臺北），月亮約方位 72.3°、仰角 29.9°。先拖離月亮再按「找月亮」；箭頭應指向返回方向，不應跳視角。NASA JPL Horizons（301、90 m、無大氣折射）對照：72.276661°、29.849192°、照亮 99.52986%。
- Android 實機：開 App 同意相機和定位，觀星窗應跟著轉。試透明度 0/50/100%、進地圖確認位置與朝向、手機放平比真北，切頁籤和回桌面時確認相機指示燈消失。秒數是定位請求間隔，不保證同時收到新座標。
- 下一步：接山峰名錄與海拔來源，以同一觀景點對照至少兩座可見山峰與一座被遮住的山峰。