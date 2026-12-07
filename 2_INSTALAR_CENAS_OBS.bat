@echo off
chcp 65001 >nul
title Streamvirtooz — Instalador Automatico no OBS
cd /d "%~dp0"

echo ============================================================
echo   STREAMVIRTOOZ — INSTALADOR PORTATIL DE CENAS NO OBS
echo ============================================================
echo.
echo ATENCAO: Feche o OBS Studio antes de continuar para que a
echo nova colecao de cenas apareca automaticamente ao abrir!
echo.
pause

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERRO] Node.js nao encontrado. Instale o Node.js LTS em https://nodejs.org/pt
    pause
    start https://nodejs.org/pt
    exit /b 1
)

node scripts/generate_obs_collection.js --install

echo.
echo ============================================================
echo   PRONTO! Proximos passos no OBS Studio:
echo   1. Clique duas vezes em 1_INICIAR_STREAMVIRTOOZ.bat
echo   2. Abra o OBS Studio
echo   3. No menu superior: Colecao de Cenas -^> Streamvirtooz
echo   4. Selecione sua Webcam em "Webcam Virtooz" e seu Microfone
echo      em "Microfone Virtooz" (ja com os filtros configurados!)
echo ============================================================
echo.
pause
