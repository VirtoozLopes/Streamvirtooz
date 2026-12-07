@echo off
chcp 65001 >nul
title Streamvirtooz — Exportar Pacote para o PC de Casa
cd /d "%~dp0"

echo ============================================================
echo   STREAMVIRTOOZ — EXPORTANDO PACOTE PORTATIL PARA CASA
echo ============================================================
echo.

set "DEST=%USERPROFILE%\Desktop\Streamvirtooz_PACOTE_CASA.zip"

echo Compactando todas as cenas, overlays, transicoes, imagens E-CAN e configuracoes...
powershell -NoProfile -Command "if (Test-Path '%DEST%') { Remove-Item '%DEST%' -Force }; $items = Get-ChildItem -Path '%~dp0' -Exclude '.git','*.zip'; Compress-Archive -Path $items.FullName -DestinationPath '%DEST%' -CompressionLevel Optimal"

if %ERRORLEVEL% EQU 0 (
    echo.
    echo [SUCESSO] Pacote criado na sua Area de Trabalho:
    echo   %DEST%
    echo.
    echo COMO USAR NO PC DE CASA:
    echo   1. Copie esse .zip para o PC de casa (pendrive, Drive ou GitHub)
    echo   2. Descompacte em uma pasta fixa (ex: C:\Streamvirtooz)
    echo   3. Clique duas vezes em 2_INSTALAR_CENAS_OBS.bat
    echo   4. Clique duas vezes em 1_INICIAR_STREAMVIRTOOZ.bat e abra o OBS!
) else (
    echo [ERRO] Nao foi possivel gerar o .zip automaticamente.
    echo Voce tambem pode copiar a pasta inteira Streamvirtooz diretamente.
)

echo.
pause
