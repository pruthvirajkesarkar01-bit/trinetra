# WebRTC native JNI & Java classes
-keep class org.webrtc.** { *; }
-dontwarn org.webrtc.**

# ML Kit Barcode Scanning
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**

# CameraX
-keep class androidx.camera.** { *; }

# OkHttp & Okio
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.codehaus.mojo.animal_sniffer.IgnoreJRERequirement

# AndroidX Security Crypto / Tink
-dontwarn com.google.crypto.tink.**
-dontwarn javax.annotation.**
