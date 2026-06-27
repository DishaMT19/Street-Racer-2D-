@echo off
echo ===================================================
echo     STREET RACER 2D - SYNTHWAVE SERVER LAUNCHER
echo ===================================================
echo.

cd /d "%~dp0"

:: Check if virtual environment exists
if not exist "venv" (
    echo [SYSTEM] Creating Python virtual environment...
    python -m venv venv
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment. Ensure Python is installed.
        pause
        exit /b 1
    )
    echo [SYSTEM] Virtual environment created successfully.
    echo.
)

:: Activate virtual environment
echo [SYSTEM] Activating virtual environment...
call venv\Scripts\activate
if errorlevel 1 (
    echo [ERROR] Failed to activate virtual environment.
    pause
    exit /b 1
)
echo.

:: Install dependencies
echo [SYSTEM] Verifying dependencies...
python -m pip install --upgrade pip
pip install -r requirements.txt
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies.
    pause
    exit /b 1
)
echo.

:: Start server
echo [SYSTEM] Starting Street Racer 2D server...
echo [INFO] Open your browser and navigate to: http://127.0.0.1:5000
echo [INFO] Press Ctrl+C in this terminal to shut down the server.
echo.
python app.py

pause
