# 反编译还原说明

目标：把发布用的 `聪明格-1.4.apk`（120 KB，27 个条目）还原成可继续开发的工程。

## 结论

这不是加固/混淆过的应用，反而极其"素"：

- 主体是纯前端单页应用，代码在 `assets/` 里，**原样可读**，没有 webpack 打包、没有混淆、没有压缩
- `classes.dex` 只有 6.5 KB，只有一个 Activity 和一个存储桥，职责就是"装一个 WebView"
- 资源只有图标、一个主题、一个字符串，无第三方库、无 framework 依赖

所以还原几乎是"解压 + 抄一遍"。

## 步骤

```bash
# 1. 解包，取出 assets（纯文本，直接就是源码）
unzip -o 聪明格-1.4.apk -d raw/

# 2. 解码 AndroidManifest 与资源（二进制 AXML → 明文）
apktool d -f -o apktool 聪明格-1.4.apk

# 3. 查看包信息
aapt dump badging 聪明格-1.4.apk
```

得到的信息：

| 项 | 值 |
| --- | --- |
| package | com.dsh.congmingge |
| versionName / versionCode | 1.4 / 8 |
| minSdk / targetSdk | 23 / 34 |
| 权限 | android.permission.VIBRATE |
| 入口 | .MainActivity（portrait，configChanges 全套） |

## smali → Java 的还原

`classes.dex` 里只有 5 个类：

```
com/dsh/congmingge/MainActivity
com/dsh/congmingge/MainActivity$1     // 长按拦截
com/dsh/congmingge/MainActivity$2     // WebViewClient
com/dsh/congmingge/MainActivity$3     // 返回键的 ValueCallback
com/dsh/congmingge/MainActivity$StorageBridge  // JS 存储接口
```

对应关系：

| 原 smali 行为 | 还原后的 Java |
| --- | --- |
| `setStatusBarColor(parseColor("#F3EEE3"))` | 同 |
| SDK ≥ 26 导航栏 `#F3EEE3`，否则 `#173B32` | 同 |
| `addFlags(0x80)` | `FLAG_KEEP_SCREEN_ON`（不熄屏） |
| `setSystemUiVisibility(0x2010 / 0x2000)` | LAYOUT_STABLE\|LAYOUT_FULLSCREEN\|LIGHT_STATUS_BAR / LAYOUT_FULLSCREEN |
| `setOverScrollMode(2)` | `OVER_SCROLL_NEVER` |
| WebSettings 一组开关 | 同（用了已废弃 API，行为与 targetSdk 34 的原版一致） |
| UA 追加 `" CongMingGe/1.0"` | 同 |
| `addJavascriptInterface(new StorageBridge(), "AndroidStorage")` | 同 |
| `onBackPressed` 调 `window.androidBack()`，非 `"true"` 则走默认返回 | 同（默认返回包了一层 `performDefaultBack()`，因为匿名类里不能直接写 `super`） |
| `onPause` 调 `window.androidPause()` | 同 |
| `onDestroy` 移除桥并 `destroy()` | 同 |
| `StorageBridge`：SharedPreferences `cmg_store` + get/set/remove，全部 try-catch 吞异常 | 同 |

## 与 APK 的差异

1. **签名**：重新构建用自己的 key，与原版不同，不能覆盖安装。
2. **`setAllowContentAccess` 等废弃 API**：原版在 targetSdk 34 下调用了 `setAllowContentAccess` / `setAllowFileAccessFromFileURLs` / `setAllowUniversalAccessFromFileURLs` / `setDatabaseEnabled` / `setBuiltInZoomControls` / `setDisplayZoomControls`。这些在 API 30+ 已被忽略，删除不影响行为，因此保留注释而未调用。
3. **`public.xml`**：apktool 导出的固定资源 ID 表在 Gradle 构建中不需要，已删除。
4. **长按监听**：原版用匿名内部类（`MainActivity$1`）直接 `return true`，还原为等价的匿名 `OnLongClickListener`。

## 校验方法

```bash
# 语法自检（六份 JS 均通过）
for f in assets/*.js; do node --check "$f"; done

# 资源清单对比：APK 27 个条目 vs 仓库
unzip -l 聪明格-1.4.apk
```

`assets/` 里的 7 个文件与 APK 内文件**逐字节相同**（未改动），可以直接 diff 验证。
