Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
Name "Forge"
OutFile "release\forge-setup-4.0.0.exe"
InstallDir "$LOCALAPPDATA\Programs\Forge"
InstallDirRegKey HKCU "Software\Forge\TrainingJournal" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID zlib
SetDateSave on
SetOverwrite on
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "4.0.0.0"
VIAddVersionKey "ProductName" "Forge"
VIAddVersionKey "CompanyName" "Forge"
VIAddVersionKey "FileDescription" "Forge Training Journal Setup"
VIAddVersionKey "FileVersion" "4.0.0"
VIAddVersionKey "ProductVersion" "4.0.0"
VIAddVersionKey "LegalCopyright" "Forge contributors"
!define MUI_ICON "forge.ico"
!define MUI_UNICON "forge.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Forge.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch Forge"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  SetShellVarContext current
  FindWindow $0 "Chrome_WidgetWin_1" "Forge"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Close Forge before installing or upgrading."
    Abort
  ${EndIf}
FunctionEnd
Section "Forge"
  SetOutPath "$INSTDIR"
  File /r "release\win-unpacked\*"
  File "forge.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Forge"
  CreateShortCut "$SMPROGRAMS\Forge\Forge.lnk" "$INSTDIR\Forge.exe" "" "$INSTDIR\forge.ico"
  CreateShortCut "$SMPROGRAMS\Forge\Uninstall Forge.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\Forge.lnk" "$INSTDIR\Forge.exe" "" "$INSTDIR\forge.ico"
  WriteRegStr HKCU "Software\Forge\TrainingJournal" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "DisplayName" "Forge"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "DisplayVersion" "4.0.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "DisplayIcon" "$INSTDIR\forge.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "Publisher" "Forge"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal" "NoRepair" 1
SectionEnd
Function un.onInit
  SetShellVarContext current
  FindWindow $0 "Chrome_WidgetWin_1" "Forge"
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Close Forge before uninstalling."
    Abort
  ${EndIf}
FunctionEnd
Section "Uninstall"
  Delete "$DESKTOP\Forge.lnk"
  Delete "$SMPROGRAMS\Forge\Forge.lnk"
  Delete "$SMPROGRAMS\Forge\Uninstall Forge.lnk"
  RMDir "$SMPROGRAMS\Forge"
  !include "remove-package.nsh"
  Delete "$INSTDIR\forge.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ForgeTrainingJournal"
  DeleteRegKey HKCU "Software\Forge\TrainingJournal"
  # The persistent userData journal in AppData\Roaming\Forge is deliberately untouched.
SectionEnd
