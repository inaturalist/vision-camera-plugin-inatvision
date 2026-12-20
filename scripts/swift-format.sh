#!/bin/bash

# Formats the hand-written Swift files with swift-format.
# Follows scripts/swift-format.sh of react-native-vision-camera.

set -e

SWIFT_DIRS=(
  "ios"
)

if which swift >/dev/null; then
  DIRS=$(printf "%s " "${SWIFT_DIRS[@]}")
  find $DIRS -type f \( -name "*.swift" \) -not -path "*/build/*" -print0 | while read -d $'\0' file; do
    swift format --configuration ./config/.swift-format --in-place "$file"
  done
  echo "Swift Format done!"
else
  echo "error: swift not installed, install the toolchain with Xcode."
  exit 1
fi
