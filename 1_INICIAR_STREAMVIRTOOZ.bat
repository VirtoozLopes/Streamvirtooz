@echo off
chcp 65001 >nul
title Streamvirtooz — Servidor & Painel de Direcao
cd /d "%~dp0"

echo ============================================================
echo   STREAMVIRTOOZ — INICIANDO OVERLAYS E PAINEL DE DIRECAO
echo ============================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [AVISO] O Node.js nao foi encontrado neste computador.
    echo Ele e gratuito, leve e necessario apenas para rodar o servidor local dos overlays.
    echo.
    echo Vou abrir a pagina oficial de download do Node.js (baixe a versao LTS).
    echo Depois de instalar, clique duas vezes neste arquivo novamente!
    pause
    start https://nodejs.org/pt
    exit /b 1
)

echo Abrindo o Painel de Direcao no navegador...
start "" "http://localhost:3456/panel/"

echo.
echo Mantenha esta janela aberta enquanto estiver no OBS!
echo.
node server.js
pause
