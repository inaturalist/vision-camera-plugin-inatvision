/*
 * Copyright 2020 Google LLC. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

package com.visioncameraplugininatvision;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.Image;
import android.media.Image.Plane;
import android.net.Uri;
import android.provider.MediaStore;
import androidx.annotation.Nullable;
import androidx.camera.core.ImageProxy;
import java.io.IOException;
import java.io.InputStream;

/** Utils functions for bitmap conversions. */
public class BitmapUtils {
  private static final String TAG = "BitmapUtils";

  /**
   * Crops the center square of a YUV_420_888 {@code image}, with {@code cropRatio} of its shorter
   * side, and scales it to {@code size} x {@code size}. Only the square is converted to RGB.
   */
  public static Bitmap cropCenterAndScale(
      Image image, YuvConverter converter, double cropRatio, int size) {
    int side = centerSquareSide(image.getWidth(), image.getHeight(), cropRatio);
    int left = (image.getWidth() - side) / 2;
    int top = (image.getHeight() - side) / 2;
    Plane[] planes = image.getPlanes();
    int[] pixels =
        converter.convert(
            planes[0].getBuffer(),
            planes[0].getRowStride(),
            planes[1].getBuffer(),
            planes[2].getBuffer(),
            planes[1].getRowStride(),
            planes[1].getPixelStride(),
            left,
            top,
            side,
            side);
    Bitmap square = Bitmap.createBitmap(pixels, side, side, Bitmap.Config.ARGB_8888);
    Bitmap scaled = Bitmap.createScaledBitmap(square, size, size, true);
    // Returns its input when there is nothing to scale
    if (scaled != square) {
      square.recycle();
    }
    return scaled;
  }

  /** The side of the center square: at least one pixel, there are no empty bitmaps. */
  private static int centerSquareSide(int width, int height, double cropRatio) {
    return Math.max(1, (int) Math.round(Math.min(width, height) * cropRatio));
  }

  /**
   * Crops the center square of {@code bitmap}, with {@code cropRatio} of its shorter side,
   * and scales it to {@code size} x {@code size}. Does not recycle {@code bitmap}.
   */
  public static Bitmap cropCenterAndScale(Bitmap bitmap, double cropRatio, int size) {
    int minDim = centerSquareSide(bitmap.getWidth(), bitmap.getHeight(), cropRatio);
    int cropX = (bitmap.getWidth() - minDim) / 2;
    int cropY = (bitmap.getHeight() - minDim) / 2;
    Bitmap cropped = Bitmap.createBitmap(bitmap, cropX, cropY, minDim, minDim);
    Bitmap scaled = Bitmap.createScaledBitmap(cropped, size, size, true);
    // Both calls return their input when there is nothing to do
    if (cropped != bitmap && cropped != scaled) {
      cropped.recycle();
    }
    return scaled;
  }

  /**
   * Decodes the image file at {@code uri}, a file path or a {@code file://} URL. Null when the
   * file cannot be read as an image.
   */
  @Nullable
  public static Bitmap decodeFile(String uri) {
    return BitmapFactory.decodeFile(Uri.parse(uri).getPath());
  }
}
