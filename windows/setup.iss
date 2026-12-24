; Makes "Tidemark Setup.exe". Installs for this user only, so Windows asks for no administrator password.
; Your own things are in %LOCALAPPDATA%\Tidemark and stay when you update or uninstall.
; First: cargo build --release. The number comes from version.json:  ISCC /DVersion=1.2.3 windows\setup.iss
#ifndef Version
  #error The version is missing
#endif

[Setup]
AppId={{6C0B7D52-9C1E-4B7B-9A0E-5B8F0F3C7A41}
AppName=Tidemark
AppVersion={#Version}
VersionInfoVersion={#Version}
AppVerName=Tidemark
DefaultDirName={localappdata}\Programs\Tidemark
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=Tidemark Setup
SetupIconFile=..\app\icons\icon.ico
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

; The files of version 1, which was made with Python
[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "..\target\release\tidemark.exe"; DestDir: "{app}"; DestName: "Tidemark.exe"; Flags: ignoreversion

; Windows shows notifications only from programs with this ID in the Start menu (app/src/windows/notify.rs)
[Icons]
Name: "{autoprograms}\Tidemark"; Filename: "{app}\Tidemark.exe"; AppUserModelID: "Tidemark.Tidemark"
Name: "{autodesktop}\Tidemark"; Filename: "{app}\Tidemark.exe"; AppUserModelID: "Tidemark.Tidemark"; Tasks: desktopicon

[Run]
Filename: "{app}\Tidemark.exe"; Description: "Open Tidemark"; Flags: postinstall nowait skipifsilent
; After an update the program that asked for it opens again
Filename: "{app}\Tidemark.exe"; Flags: nowait; Check: Updating

[Code]
{ Tidemark starts this setup itself with /waitfor=<its process> when you press Update. Its files are free only after it has ended. }
function OpenProcess(Access: Cardinal; Inherit: Integer; Id: Cardinal): THandle; external 'OpenProcess@kernel32.dll stdcall';
function WaitForSingleObject(H: THandle; Ms: Cardinal): Cardinal; external 'WaitForSingleObject@kernel32.dll stdcall';
function CloseHandle(H: THandle): Integer; external 'CloseHandle@kernel32.dll stdcall';

function WaitFor: Integer;
begin
  Result := StrToIntDef(ExpandConstant('{param:waitfor|0}'), 0);
end;

function Updating: Boolean;
begin
  Result := WaitFor <> 0;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  H: THandle;
begin
  Result := '';
  if Updating then
  begin
    H := OpenProcess($100000, 0, WaitFor);
    if H <> 0 then
    begin
      WaitForSingleObject(H, 30000);
      CloseHandle(H);
    end;
  end;
end;
