; Makes "Flowdex Setup.exe". Installs for this user only, so Windows asks for no administrator password.
; Your own things are in %LOCALAPPDATA%\Tidemark (the first name of the program) and stay when you update or uninstall.
; First: cargo build --release. The number comes from version.json:  ISCC /DVersion=1.2.3 windows\setup.iss
#ifndef Version
  #error The version is missing
#endif

[Setup]
; The same as ever, so this replaces the versions called Tidemark, in the folder they are in
AppId={{6C0B7D52-9C1E-4B7B-9A0E-5B8F0F3C7A41}
AppName=Flowdex
AppVersion={#Version}
VersionInfoVersion={#Version}
AppVerName=Flowdex
DefaultDirName={localappdata}\Programs\Flowdex
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=Flowdex Setup
SetupIconFile=..\app\icons\icon.ico
UninstallDisplayIcon={app}\Flowdex.exe
; Versions with the first name have the same mark, so the setup sees them too
AppMutex=TidemarkProgram
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

[Tasks]
Name: desktopicon; Description: "Put an icon on the desktop"

; The files of version 1, which was made with Python, and what still has the first name
[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"
Type: files; Name: "{app}\Tidemark.exe"
Type: files; Name: "{autoprograms}\Tidemark.lnk"
Type: files; Name: "{autodesktop}\Tidemark.lnk"

[Files]
Source: "..\target\release\flowdex.exe"; DestDir: "{app}"; DestName: "Flowdex.exe"; Flags: ignoreversion

; Windows shows notifications only from programs with this ID in the Start menu (app/src/windows/notify.rs)
[Icons]
Name: "{autoprograms}\Flowdex"; Filename: "{app}\Flowdex.exe"; AppUserModelID: "Flowdex.Flowdex"
Name: "{autodesktop}\Flowdex"; Filename: "{app}\Flowdex.exe"; AppUserModelID: "Flowdex.Flowdex"; Tasks: desktopicon

[Run]
Filename: "{app}\Flowdex.exe"; Description: "Open Flowdex"; Flags: postinstall nowait skipifsilent
; After an update the program that asked for it opens again
Filename: "{app}\Flowdex.exe"; Flags: nowait; Check: Updating

[Code]
{ Flowdex starts this setup itself with /waitfor=<its process> when you press Update. Its files are free only after it has ended. }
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
