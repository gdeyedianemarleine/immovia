# LOGIS PRO AFRICA V3.0 — Guide de Build Android (Capacitor)

Ce guide décrit l'installation des prérequis, la configuration de sécurité, la compilation Debug et la signature Release (APK et Android App Bundle `.aab`) de l'application Android **LOGIS PRO AFRICA** (`com.logisproafrica.app`).

---

## 1. Architecture & règles de sécurité

- **Bundle web embarqué** : Capacitor embarque les ressources statiques de `../public` (`webDir: "../public"`) et les sert localement sous le schéma sécurisé `https` (`server.androidScheme: "https"`).
- **HTTPS strict** : `android.allowMixedContent` est fixé à `false` et `server.cleartext` est fixé à `false`. Aucun trafic HTTP en clair n'est autorisé en production.
- **Zéro `localhost` en production** : le fichier `capacitor.config.json` ne doit **jamais** pointer vers `http://localhost` ou une IP locale pour un serveur distant de production.
- **Zéro secret serveur embarqué** : aucune clé API privée, aucun mot de passe de base de données, aucun secret JWT ou Paystack ne doit être placé dans `mobile/` ou `public/`. L'application mobile communique exclusivement avec l'API HTTPS de l'agence.
- **Aucun binaire factice** : les scripts `scripts/build_android.ps1` et `scripts/build_android.sh` vérifient la présence réelle du JDK et du SDK Android avant toute compilation.

---

## 2. Prérequis

| Outil | Version recommandée | Vérification |
| --- | --- | --- |
| **Node.js & npm** | Node.js >= 20 (Node 24 LTS utilisé par le projet) | `node -v` et `npm -v` |
| **JDK (Java Development Kit)** | **JDK 17** (Eclipse Temurin / OpenJDK 17) | `java -version` |
| **Android SDK** | API 34 / 35 (`platforms;android-35`, `build-tools;35.0.0`, `platform-tools`) | `sdkmanager --list` |
| **Gradle** | Wrapper `./gradlew` généré automatiquement par Capacitor (`cap add android`) | `./gradlew --version` |

### Variables d'environnement requises

**Windows (PowerShell) :**
```powershell
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.13.11-hotspot"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
```

**Linux / macOS (Bash/Zsh) :**
```bash
export JAVA_HOME="/usr/lib/jvm/java-17-openjdk"
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

> **Note** : Acceptez les licences Android SDK avant la première compilation :
> ```bash
> sdkmanager --licenses
> ```

---

## 3. Initialisation du projet Capacitor Android

Depuis la racine du dépôt :

```bash
cd mobile
npm install
npx cap add android
npx cap sync android
```

La commande `npx cap add android` génère le dossier natif `mobile/android/`. Relancez `npx cap sync android` après chaque mise à jour de `public/` ou des plugins Capacitor.

---

## 4. Permissions Android minimales

Dans `mobile/android/app/src/main/AndroidManifest.xml`, limitez strictement les permissions aux besoins réels de l'application :

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.CAMERA" />

<uses-feature
    android:name="android.hardware.camera"
    android:required="false" />
```

- `INTERNET` : communication HTTPS avec le serveur de l'agence.
- `ACCESS_NETWORK_STATE` : détection du mode hors-ligne (`@capacitor/network`).
- `CAMERA` : scan de documents / pièces d'identité / photos d'états des lieux (`@capacitor/camera`). `required="false"` permet l'installation sur les tablettes sans caméra arrière.
- **Stockage** : `@capacitor/filesystem` et `@capacitor/preferences` utilisent le stockage interne privé de l'application (Scoped Storage Android 11+). N'ajoutez pas `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` sauf besoin spécifique documenté.

---

## 5. Configuration de l'URL HTTPS du serveur d'agence

L'application mobile ne doit pas contenir d'URL de serveur figée en `localhost`. Pour connecter l'application à l'instance de votre agence :

1. Déployez le serveur LOGIS PRO AFRICA derrière un certificat TLS valide (ex. `https://agence.logisproafrica.com`).
2. Configurez l'URL HTTPS de l'agence directement depuis les paramètres / l'écran de connexion de l'application (stockée localement via `@capacitor/preferences`).
3. Vérifiez que les en-têtes CORS du serveur autorisent l'origine Capacitor `https://localhost` (origine interne de la WebView Android lorsque `androidScheme` est `https`) sans exposer de secrets dans le client.

---

## 6. Build Debug APK

### Via les scripts automatisés (recommandé)

**Windows (PowerShell) :**
```powershell
.\scripts\build_android.ps1 -Mode debug
```

**Linux / macOS :**
```bash
./scripts/build_android.sh debug
```

Le script vérifie JDK + Android SDK, exécute `npx cap sync android`, lance Gradle `assembleDebug` et copie l'APK généré dans `dist/android/logis-pro-africa-debug.apk`.

### Via Gradle directement

```bash
cd mobile
npx cap sync android
cd android
./gradlew assembleDebug
```

Sortie Gradle : `mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 7. Génération et stockage sécurisé du Keystore Release

Un **Keystore Release** est indispensable pour signer les versions distribuées en production et sur Google Play. **Ne committez jamais le fichier `.jks` / `.keystore` ni ses mots de passe dans Git.**

### Générer le Keystore avec `keytool`

```bash
keytool -genkeypair -v \
  -keystore logis-pro-africa-release.jks \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -alias logisproafrica
```

### Bonnes pratiques de stockage

1. Placez `logis-pro-africa-release.jks` hors du dépôt Git (ex. coffre-fort matériel, gestionnaire de secrets d'entreprise ou secrets CI/CD encodés en base64).
2. Conservez une sauvegarde chiffrée hors-site : la perte du keystore empêche toute mise à jour de l'application sur Google Play (sauf si Google Play App Signing est activé).
3. Créez un fichier local **non versionné** `mobile/android/keystore.properties` (ajoutez-le au `.gitignore`) :

```properties
storeFile=/chemin/securise/logis-pro-africa-release.jks
storePassword=MOT_DE_PASSE_STORE
keyAlias=logisproafrica
keyPassword=MOT_DE_PASSE_CLE
```

---

## 8. Configuration de la signature et Build Release (APK & AAB)

### Configurer `signingConfigs` dans `mobile/android/app/build.gradle`

Chargez `keystore.properties` sans jamais coder de mot de passe en dur :

```groovy
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {
    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
            if (keystorePropertiesFile.exists()) {
                signingConfig signingConfigs.release
            }
        }
    }
}
```

### Compiler l'APK Release et l'AAB Google Play

**Windows (PowerShell) :**
```powershell
# APK Release uniquement
.\scripts\build_android.ps1 -Mode release

# Android App Bundle (.aab) pour Google Play
.\scripts\build_android.ps1 -Mode bundle

# Debug APK + Release APK + Release AAB
.\scripts\build_android.ps1 -Mode all
```

**Linux / macOS :**
```bash
./scripts/build_android.sh release
./scripts/build_android.sh bundle
./scripts/build_android.sh all
```

### Vérifier la signature avant publication

```bash
# Vérifier l'APK Release
apksigner verify --verbose dist/android/logis-pro-africa-release.apk

# Vérifier l'AAB Release
jarsigner -verify -verbose -certs dist/android/logis-pro-africa-release.aab
```

### Publication sur Google Play Console

1. Importez le fichier `dist/android/logis-pro-africa-release.aab` dans Google Play Console (piste Test interne puis Production).
2. Activez **Google Play App Signing** pour sécuriser la clé de distribution.
3. Renseignez la fiche de sécurité des données (permissions `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`).

---

## 9. Dépannage

- **Android SDK introuvable** : vérifiez `ANDROID_HOME` ou `ANDROID_SDK_ROOT`. Lancez `.\scripts\build_android.ps1 -CheckOnly` (ou `./scripts/build_android.sh --check-only`) pour diagnostiquer l'environnement.
- **Erreur de version Java** : Capacitor 7 / Android Gradle Plugin requiert **JDK 17+**. Vérifiez `java -version` et `JAVA_HOME`.
- **Licences SDK non acceptées** : exécutez `sdkmanager --licenses` puis relancez le build.
- **Sorties finales** : tous les artefacts réels générés par Gradle sont copiés dans `dist/android/`.
