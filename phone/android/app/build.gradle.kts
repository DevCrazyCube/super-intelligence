import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "io.github.devcrazycube.si_phone"
    compileSdk = flutter.compileSdkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "io.github.devcrazycube.si_phone"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // a build for one kind of phone (flutter build apk --target-platform android-arm64) carries only that kind's
    // native code: the barcode reader brings it for all three
    val abis = mapOf("android-arm64" to "arm64-v8a", "android-arm" to "armeabi-v7a", "android-x64" to "x86_64")
    val only = (project.findProperty("target-platform") as String?)?.split(",")?.mapNotNull { abis[it] }.orEmpty()
    if (only.isNotEmpty()) packaging { jniLibs { excludes += abis.values.filter { it !in only }.map { "lib/$it/**" } } }

    // The release key lives outside the repository: key.properties (storeFile, storePassword, keyAlias, keyPassword)
    // in ~/.agents/si/phone, or wherever SI_SIGNING points. Without it a release build is signed with the debug key.
    val signing = File(System.getenv("SI_SIGNING") ?: "${System.getProperty("user.home")}/.agents/si/phone/key.properties")
    signingConfigs {
        if (signing.isFile) {
            val p = Properties().apply { signing.inputStream().use { load(it) } }
            create("release") {
                storeFile = File(signing.parentFile, p.getProperty("storeFile"))
                storePassword = p.getProperty("storePassword")
                keyAlias = p.getProperty("keyAlias")
                keyPassword = p.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
