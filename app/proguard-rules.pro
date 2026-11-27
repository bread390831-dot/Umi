# 保持 JS 桥的方法名，否则 @JavascriptInterface 会被混淆掉
-keepclassmembers class com.dsh.congmingge.MainActivity$StorageBridge {
    public *;
}
