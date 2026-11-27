# 聪明格 · KenKen

一款**完全离线**的安卓益智游戏合集：聪明格（KenKen）、6×6 数独、24 点。
整个游戏是一个单页 Web 应用，外面套了一层极轻的 Android WebView 壳——没有框架、没有构建步骤、没有第三方依赖。

- 包名：`com.dsh.congmingge`
- 版本：1.4（versionCode 8）——仓库根目录的 `聪明格-1.4.apk` 就是还原所依据的原始包
- minSdk 23 / targetSdk 34
- 权限：只有 `VIBRATE`（震动反馈），**不联网**

## 玩法功能

| 模式 | 内容 |
| --- | --- |
| 聪明格 KenKen | 4×4 / 5×5 / 6×6 / 7×7 四档，四则运算笼子，每题唯一解 |
| 极速挑战 | 2 / 3 / 4 分钟倒计时，复用同尺寸题库 |
| 考试模式 | 10 分钟连续完成 3 道同尺寸题，交卷后统一评分，不能暂停/提示/看答案 |
| 6×6 数独 | 2×3 宫，含极速与考试 |
| 24 点 | 简单 1–6 / 中等 1–9 / 困难 1–13，含极速与考试 |
| 成绩统计 | 连胜、最佳时间、完成题数，本地保存 |

题库都在 `assets/bank*.js` 里，已逐一验证唯一解；每局带 1–2 个数字提示。

## 技术结构

```
app/src/main/
├── assets/                     前端全部逻辑（原样，无构建）
│   ├── index.html              单页骨架 + SVG 图标 + 各屏 section
│   ├── styles.css              全部样式（米色/玉色主题）
│   ├── app.js                  主逻辑：关卡、计时、评分、24 点、统计
│   ├── sudoku.js               6×6 数独逻辑
│   ├── bank.js                 聪明格题库
│   ├── bank24.js               24 点题库
│   ├── bank_sudoku6.js         数独题库
│   └── block24.js              24 点方块拖拽组件
├── java/com/dsh/congmingge/
│   └── MainActivity.java       WebView 宿主 + 返回键转发 + 存储桥
└── res/                        图标、主题、字符串
```

Android 侧的职责很少：

1. 建一个全屏 WebView，加载 `file:///android_asset/index.html`，状态栏/导航栏染成米色；
2. 返回键先问页面（`window.androidBack()`），页面不处理才退出；`onPause` 时通知页面（`window.androidPause()`）暂停计时；
3. 注册 `AndroidStorage` JS 接口，把存档写进 SharedPreferences（页面里查不到该接口时自动降级到 `localStorage`）。

## 怎么跑

**当成网页跑（最快）**

```bash
cd app/src/main/assets
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

直接双击 `index.html`（file:// 打开）也可以。

**打成 APK**

用 Android Studio 直接打开仓库根目录，或命令行：

```bash
./gradlew assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

> 仓库没有附带 Gradle Wrapper 的 jar 二进制；Android Studio 首次打开会自动生成，命令行环境可先执行 `gradle wrapper`。

## 关于这份源码

原始发布物是编译好的 APK（无源码）。本仓库的内容由 v1.4 的 APK 反编译还原而来：

- `assets/`：从 APK 里**原样提取**（JS 未混淆、未压缩，与线上版本逐字节一致）
- `res/`：apktool 解码后的资源（图标、主题、字符串）
- `Java`：由 smali 回译成可读 Java，行为与原版一致

重新打包后的 APK 用的是你自己的签名，和原版签名不同，**不能覆盖安装**，需要先卸载原版。还原过程与校验细节见 [docs/REVERSE.md](docs/REVERSE.md)。

## 许可

暂未声明开源协议。若要商用或再分发，请先确认原始版权归属。
