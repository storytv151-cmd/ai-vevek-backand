#!/bin/zsh

# Define servers
servers=(
    "main_server"
    "memorable_server"
    "message_server"
    "news_server"
    "notification_server"
    "user_server"
)

# Get the absolute root path
ROOT_DIR=$(pwd)

echo "\033[0;36m========================================\033[0m"
echo "\033[0;36m   Starting all AI-CHAT micro-services\033[0m"
echo "\033[0;36m========================================\033[0m"
echo ""

for server in "${servers[@]}"; do
    SERVER_PATH="$ROOT_DIR/$server"
    
    if [ -d "$SERVER_PATH" ]; then
        echo "  \033[0;32m[+] Starting $server ...\033[0m"
        
        # Open a new Terminal window/tab and run npm run watch
        # We use AppleScript to tell Terminal to do this
        osascript <<EOF
            tell application "Terminal"
                do script "cd '$SERVER_PATH' && npm run watch"
            end tell
EOF
    else
        echo "  \033[0;31m[!] Folder not found: $server\033[0m"
    fi
done

echo ""
echo "\033[0;36mAll servers launched!\033[0m"
echo "\033[0;90mEach server is running in its own Terminal window.\033[0m"
echo ""
