; =============================================================================
; LOGIS PRO AFRICA V3.0 — Script d'installation Inno Setup 6 (Windows 64-bit)
; Produit : dist\windows\LogisProAfrica_Setup.exe
; =============================================================================

#define MyAppName "LOGIS PRO AFRICA"
#define MyAppVersion "3.0.0"
#define MyAppPublisher "LOGIS PRO AFRICA"
#define MyAppURL "https://logispro.africa"
#define MyAppExeName "LogisProAfrica.cmd"
#define MyAppDiagName "LogisProAfrica_Diagnostics.cmd"

[Setup]
AppId={{8F4B2C1D-3E7A-4A92-9B5C-6D1E0F4A3000}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} V{#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\LogisProAfrica
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
LicenseFile=license.txt
OutputDir=..\..\dist\windows
OutputBaseFilename=LogisProAfrica_Setup
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
WizardResizable=yes
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=auto
UninstallDisplayName={#MyAppName} V{#MyAppVersion}
UninstallDisplayIcon={app}\{#MyAppExeName}
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[Types]
Name: "standard"; Description: "Installation Standard (Recommandée — Bureau + Runtime)"
Name: "monoposte"; Description: "Monoposte Autonome (Hors-ligne, données locales SQLite)"
Name: "connecte"; Description: "Mode Connecté / Agence (Multi-postes & synchronisation)"

[Components]
Name: "core"; Description: "Application LOGIS PRO AFRICA V3.0 (obligatoire)"; Types: standard monoposte connecte; Flags: fixed
Name: "runtime"; Description: "Runtime Node.js embarqué (recommandé)"; Types: standard monoposte connecte
Name: "mode"; Description: "Profil de configuration initial"; Types: standard monoposte connecte
Name: "mode\standard"; Description: "Profil Standard"; Types: standard; Flags: exclusive
Name: "mode\monoposte"; Description: "Profil Monoposte (autonome)"; Types: monoposte; Flags: exclusive
Name: "mode\connecte"; Description: "Profil Connecté (agence)"; Types: connecte; Flags: exclusive

[Tasks]
Name: "desktopicon"; Description: "Créer un raccourci sur le Bureau"; GroupDescription: "Raccourcis :"; Flags: checkedonce
Name: "startmenuicon"; Description: "Créer les raccourcis dans le Menu Démarrer"; GroupDescription: "Raccourcis :"; Flags: checkedonce
Name: "autostart"; Description: "Lancer LOGIS PRO AFRICA au démarrage de Windows"; GroupDescription: "Options de démarrage :"; Flags: unchecked

[Dirs]
; Données utilisateur STRICTEMENT hors de Program Files (%LOCALAPPDATA%\LogisProAfrica)
Name: "{localappdata}\LogisProAfrica"; Flags: uninsneveruninstall
Name: "{localappdata}\LogisProAfrica\data"; Flags: uninsneveruninstall
Name: "{localappdata}\LogisProAfrica\backups"; Flags: uninsneveruninstall
Name: "{localappdata}\LogisProAfrica\logs"; Flags: uninsneveruninstall
Name: "{localappdata}\LogisProAfrica\config"; Flags: uninsneveruninstall

[Files]
; Fichiers programme copiés dans {app} (Program Files\LogisProAfrica)
Source: "..\..\dist\windows\LogisProAfrica\*"; DestDir: "{app}"; Excludes: "runtime\*"; Components: core; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\..\dist\windows\LogisProAfrica\runtime\*"; DestDir: "{app}\runtime"; Components: runtime; Flags: ignoreversion recursesubdirs createallsubdirs skipifsourcedoesntexist

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Comment: "Lancer LOGIS PRO AFRICA V3.0"; Tasks: startmenuicon
Name: "{group}\Diagnostic système {#MyAppName}"; Filename: "{app}\{#MyAppDiagName}"; WorkingDir: "{app}"; Comment: "Vérifier l'état de LOGIS PRO AFRICA"; Tasks: startmenuicon
Name: "{group}\Dossier des données utilisateur"; Filename: "{localappdata}\LogisProAfrica"; Tasks: startmenuicon
Name: "{group}\Désinstaller {#MyAppName}"; Filename: "{uninstallexe}"; Tasks: startmenuicon
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Comment: "Lancer LOGIS PRO AFRICA V3.0"; Tasks: desktopicon
Name: "{userstartup}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: autostart

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Lancer {#MyAppName} maintenant"; Flags: nowait postinstall skipifsilent shellexec

[Code]
const
  // Palette LOGIS PRO AFRICA (BGR format for Inno Setup TColor)
  COLOR_NAVY    = $002A170F; // #0F172A
  COLOR_EMERALD = $00699605; // #059669
  COLOR_WHITE   = $00FFFFFF; // #FFFFFF
  COLOR_SLATE   = $00554133; // #334155

procedure InitializeWizard();
begin
  // Style Émeraude / Marine / Blanc sur l'assistant moderne
  WizardForm.Color := COLOR_WHITE;
  WizardForm.MainPanel.Color := COLOR_NAVY;
  WizardForm.PageNameLabel.Font.Color := COLOR_WHITE;
  WizardForm.PageNameLabel.Font.Style := [fsBold];
  WizardForm.PageDescriptionLabel.Font.Color := $00D5F5E3;
  WizardForm.WelcomeLabel1.Font.Color := COLOR_NAVY;
  WizardForm.WelcomeLabel2.Font.Color := COLOR_SLATE;
  WizardForm.FinishedHeadingLabel.Font.Color := COLOR_EMERALD;
  WizardForm.FinishedLabel.Font.Color := COLOR_SLATE;
end;

function GetSelectedInstallMode(): String;
begin
  if WizardIsComponentSelected('mode\monoposte') then
    Result := 'monoposte'
  else if WizardIsComponentSelected('mode\connecte') then
    Result := 'connecte'
  else
    Result := 'standard';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  ConfigDir, ModeFile, ModeName, JsonBody: String;
begin
  if CurStep = ssPostInstall then
  begin
    ConfigDir := ExpandConstant('{localappdata}\LogisProAfrica\config');
    ForceDirectories(ConfigDir);
    ModeName := GetSelectedInstallMode();
    ModeFile := ConfigDir + '\install-mode.json';
    JsonBody := '{' + #13#10 +
      '  "app": "LogisProAfrica",' + #13#10 +
      '  "version": "{#MyAppVersion}",' + #13#10 +
      '  "installMode": "' + ModeName + '",' + #13#10 +
      '  "programDir": "' + ExpandConstant('{app}') + '"' + #13#10 +
      '}' + #13#10;
    // Escape backslashes for valid JSON
    StringChangeEx(JsonBody, '\', '\\', True);
    SaveStringToFile(ModeFile, JsonBody, False);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
  Answer: Integer;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DataDir := ExpandConstant('{localappdata}\LogisProAfrica');
    // En mode silencieux (/VERYSILENT), on préserve TOUJOURS les données utilisateur.
    if (not UninstallSilent) and DirExists(DataDir) then
    begin
      Answer := MsgBox(
        'Voulez-vous également supprimer définitivement vos données utilisateur ' +
        '(base SQLite, sauvegardes, journaux) situées dans :' + #13#10 +
        DataDir + #13#10#13#10 +
        'Recommandé : cliquez sur NON pour conserver vos données en sécurité.',
        mbConfirmation,
        MB_YESNO or MB_DEFBUTTON2
      );
      if Answer = IDYES then
      begin
        DelTree(DataDir, True, True, True);
      end;
    end;
  end;
end;
