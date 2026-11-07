@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Instaleaza Node.js 22 LTS, apoi ruleaza din nou acest fisier.
  pause
  exit /b 1
)
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run sync
if errorlevel 1 goto failed
echo.
echo Pregatire terminata. Deschide folderul android in Android Studio.
echo Pentru Gradle foloseste JDK 21 si Android SDK 35.
pause
exit /b 0
:failed
echo.
echo Pregatirea a esuat. Nu compila APK-ul pana nu se termina fara erori.
echo Verifica conexiunea la internet si mesajul de mai sus.
pause
exit /b 1