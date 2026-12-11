# Plume native voice bridge — the page calls these through the WebView.
-keep class com.plume.chat.MainActivity { *; }
-keep class com.plume.chat.MainActivity$Bridge { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keeps line numbers for readable crash reports.
-keepattributes SourceFile,LineNumberTable
