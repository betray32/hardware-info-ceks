; The optional sensor reader lives in Program Files with a task of its own. Removing the app removes it too,
; but updating the app must not: it would ask for permission every time.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ${If} ${FileExists} "$PROGRAMFILES64\CekTemp Sensors\CekTempSensors.exe"
      ExecWait '"$INSTDIR\resources\sensors\CekTempSensors.exe" disable'
    ${EndIf}
  ${EndIf}
!macroend
