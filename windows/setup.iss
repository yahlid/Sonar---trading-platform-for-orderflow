; Makes "Tidemark Setup.exe". Installs for this user only, so Windows asks for no administrator password.
; Your own things are in %LOCALAPPDATA%\Tidemark and stay when you update or uninstall.
[Setup]
AppId={{6C0B7D52-9C1E-4B7B-9A0E-5B8F0F3C7A41}
AppName=Tidemark
AppVersion=1.0.0
AppVerName=Tidemark
DefaultDirName={localappdata}\Programs\Tidemark
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=Tidemark Setup
SetupIconFile=tidemark.ico
UninstallDisplayIcon={app}\Tidemark.exe
AppMutex=TidemarkProgram
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

[Tasks]
Name: desktopicon; Description: "Put an icon on the desktop"

[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "..\dist\Tidemark\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\Tidemark"; Filename: "{app}\Tidemark.exe"
Name: "{autodesktop}\Tidemark"; Filename: "{app}\Tidemark.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Tidemark.exe"; Description: "Open Tidemark"; Flags: postinstall nowait skipifsilent
