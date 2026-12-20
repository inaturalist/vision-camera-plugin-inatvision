#!/bin/bash

# Formats the hand-written C++ and Objective-C files with clang-format.
# Follows scripts/clang-format.sh of react-native-vision-camera.

set -e

CPP_DIRS=(
  "android/src/main/cpp"
  "ios"
)

if which clang-format >/dev/null; then
  DIRS=$(printf "%s " "${CPP_DIRS[@]}")
  find $DIRS -type f \( -name "*.h" -o -name "*.hpp" -o -name "*.cpp" -o -name "*.m" -o -name "*.mm" -o -name "*.c" \) -not -path "*/build/*" -print0 | while read -d $'\0' file; do
    clang-format -style=file:./config/.clang-format -i "$file"
  done
  echo "C++ Format done!"
else
  echo "error: clang-format not installed, install with 'brew install clang-format' (or manually from https://clang.llvm.org/docs/ClangFormat.html )"
  exit 1
fi
