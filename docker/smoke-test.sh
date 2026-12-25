#!/bin/sh
# Checks the running containers from the outside: sh smoke-test.sh
# It makes a test account, so only use it on a database without real data.
set -eu
site=http://127.0.0.1:8080

expect() { # expect <what it should contain> <what it was> <name>
  case "$2" in
    *"$1"*) echo "ok: $3" ;;
    *) echo "FAILED: $3. Expected '$1' in: $2"; exit 1 ;;
  esac
}
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
sign_in() { # sign_in <visitor's address> <password>
  status "$site/api/auth/login" -H "X-Forwarded-For: $1" --json "{\"email\":\"$email\",\"password\":\"$2\"}"
}

for page in / /login /login/ /workout /workout/1 /exercise/1 /session/1 /historyScreen /manifest.json; do
  expect 200 "$(status "$site$page")" "$page"
done
expect 404 "$(status "$site/nothing/here")" "a wrong address"
expect no-cache "$(curl -sI "$site/")" "pages are checked on every visit"
script=$(curl -s "$site/" | grep -o '/_expo/static/js/[^"]*\.js' | head -n 1)
expect immutable "$(curl -sI "$site$script")" "scripts are kept"

expect '{"status":"ok"}' "$(curl -s "$site/api/health")" "the API and its database"
expect '{"message":"Not found."}' "$(curl -s "$site/api/nothing")" "errors of the API stay JSON"

email="test-$(date +%s)@example.com"
password=a-long-test-password
answer=$(curl -s "$site/api/auth/register" -H 'X-Forwarded-For: 203.0.113.1' --json "{\"email\":\"$email\",\"password\":\"$password\"}")
expect access_token "$answer" "signing up"
token=$(printf %s "$answer" | sed 's/.*"access_token":"\([^"]*\)".*/\1/')
expect 200 "$(status "$site/api/exercises" -H "Authorization: Bearer $token")" "reading your own data"
expect 401 "$(status "$site/api/exercises")" "not without signing in"

# Each visitor has their own limit, although everyone comes in through the same containers
for _ in 1 2 3 4 5 6 7 8 9 10; do sign_in 203.0.113.2 wrong-password > /dev/null; done
expect 429 "$(sign_in 203.0.113.2 "$password")" "password guessing is stopped"
expect 200 "$(sign_in 203.0.113.3 "$password")" "other visitors can still sign in"
