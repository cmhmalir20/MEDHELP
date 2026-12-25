import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The signing key is never committed. Point MEDHELP_KEYSTORE at a keystore.properties file to make a signed release.
val signing = Properties().apply {
    System.getenv("MEDHELP_KEYSTORE")?.let { path -> file(path).inputStream().use { load(it) } }
}

android {
    namespace = "pk.medhelp.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "pk.medhelp.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "SITE", "\"https://medhelp-pk.netlify.app/\"")
        // Web client ID of the Firebase project (public; the same one the website uses).
        buildConfigField("String", "GOOGLE_CLIENT_ID", "\"448032411259-gerpe8li55hjv935h6c6ujspv41j98ia.apps.googleusercontent.com\"")
    }

    signingConfigs {
        if (signing.containsKey("storeFile")) create("release") {
            storeFile = file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            // Local testing: ./gradlew assembleDebug -Psite=http://10.0.2.2:8123/
            (project.findProperty("site") as String?)?.let { buildConfigField("String", "SITE", "\"$it\"") }
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
}
